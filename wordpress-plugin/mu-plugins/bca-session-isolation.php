<?php
/**
 * Plugin Name: BrandComplianceAI Session Isolation
 * Description: Bind application API sessions to the active WordPress login.
 */
if (!defined('ABSPATH')) { exit; }

function bca_iso_path() {
    $path = wp_parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    return is_string($path) ? $path : '/';
}
function bca_iso_private_path($path) {
    return $path === '/api' || strpos($path, '/api/') === 0
        || $path === '/wp-login.php' || $path === '/app'
        || (strpos($path, '/app/') === 0 && !preg_match('~^/app/assets/[^/]+\\.(?:js|css|woff2?|ttf|png|jpe?g|svg|webp|gif|ico)$~iD', $path));
}
if (bca_iso_private_path(bca_iso_path()) && !defined('DONOTCACHEPAGE')) {
    define('DONOTCACHEPAGE', true);
}
function bca_iso_no_cache() {
    nocache_headers();
    header('Cache-Control: private, no-store, no-cache, max-age=0, must-revalidate', true);
    header('Surrogate-Control: no-store', true);
    header('Pragma: no-cache', true);
    header('Vary: Cookie, Authorization', false);
    do_action('litespeed_control_set_nocache', 'BrandComplianceAI authenticated request');
}
function bca_iso_secure() {
    return is_ssl() || wp_parse_url(home_url(), PHP_URL_SCHEME) === 'https';
}
function bca_iso_cookie($name, $value, $expires) {
    return setcookie($name, $value, [
        'expires' => $expires, 'path' => '/', 'secure' => bca_iso_secure(),
        'httponly' => true, 'samesite' => 'Lax',
    ]);
}
function bca_iso_clear() {
    foreach (['bca_session', 'bca_wp_binding'] as $name) {
        bca_iso_cookie($name, '', time() - 3600);
        unset($_COOKIE[$name]);
    }
}
// WP login, reauthentication, logout and cookie clearing invalidate prior app identity.
add_action('set_logged_in_cookie', 'bca_iso_clear', 10, 0);
add_action('clear_auth_cookie', 'bca_iso_clear', 10, 0);
add_action('wp_logout', 'bca_iso_clear', 10, 0);

function bca_iso_binding($user_id, $wp_token, $app_token, $key) {
    return hash_hmac('sha256', $user_id . "\n" . hash('sha256', $wp_token) . "\n" . hash('sha256', $app_token), $key);
}
function bca_iso_matches($user_id, $wp_token, $app_token, $binding, $key) {
    return $user_id > 0 && is_string($wp_token) && $wp_token !== ''
        && is_string($app_token) && $app_token !== '' && is_string($binding)
        && hash_equals(bca_iso_binding($user_id, $wp_token, $app_token, $key), $binding);
}
function bca_iso_error($status, $message) {
    bca_iso_no_cache();
    wp_send_json(['message' => $message], $status);
}
function bca_iso_require_login() {
    if (!is_user_logged_in() || !wp_get_session_token()) {
        bca_iso_clear();
        bca_iso_error(401, 'WordPress session expired');
    }
}
function bca_iso_require_post() {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        bca_iso_error(405, 'Method not allowed');
    }
    bca_iso_require_login();
    if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
        bca_iso_error(403, 'Cross-site request blocked');
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $home = wp_parse_url(home_url());
    $expected = $home['scheme'] . '://' . $home['host'] . (isset($home['port']) ? ':' . $home['port'] : '');
    if ($origin !== '' && $origin !== $expected) {
        bca_iso_error(403, 'Request origin not allowed');
    }
    $nonce = $_SERVER['HTTP_X_BCA_WP_NONCE'] ?? '';
    if (!is_string($nonce) || !wp_verify_nonce($nonce, 'bca_wordpress_auth')) {
        bca_iso_error(403, 'Invalid WordPress session nonce');
    }
}
function bca_iso_exchange($reuse = false) {
    bca_iso_require_post();
    $user = wp_get_current_user();
    $email = strtolower(trim($user->user_email));
    // One browser round-trip: use the bound session if valid; otherwise
    // establish a fresh session using the already authenticated WP account.
    if ($reuse) {
        $current = bca_iso_reusable_user($email);
        if ($current !== null) {
            bca_iso_no_cache();
            wp_send_json(['user' => $current, 'nonce' => wp_create_nonce('bca_wordpress_auth'), 'email' => $email], 200);
        }
    }
    $uid = (string) $user->ID;
    $timestamp = (string) time();
    $name = base64_encode($user->display_name ?: $user->user_login);
    $secret = defined('BCA_WORDPRESS_SSO_SECRET') ? BCA_WORDPRESS_SSO_SECRET :
        (function_exists('bca_sso_secret') ? bca_sso_secret() : getenv('WORDPRESS_SSO_SECRET'));
    $backend = defined('BCA_BACKEND_URL') ? BCA_BACKEND_URL :
        (function_exists('bca_backend_url') ? bca_backend_url() : '');
    if (!is_string($secret) || $secret === '' || !is_string($backend) || wp_parse_url($backend, PHP_URL_SCHEME) !== 'https') {
        bca_iso_error(503, 'WordPress SSO configuration unavailable');
    }
    $signature = hash_hmac('sha256', implode("\n", [$timestamp, $uid, $email, $name]), $secret);
    $response = wp_remote_post(rtrim($backend, '/') . '/auth/wordpress/exchange', [
        'timeout' => 20, 'redirection' => 0, 'sslverify' => true,
        'headers' => [
            'X-BCA-WP-User-ID' => $uid, 'X-BCA-WP-Email' => $email,
            'X-BCA-WP-Name-B64' => $name, 'X-BCA-WP-Timestamp' => $timestamp,
            'X-BCA-WP-Signature' => $signature,
        ],
    ]);
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 201 && wp_remote_retrieve_response_code($response) !== 200) {
        bca_iso_clear();
        bca_iso_error(502, 'Could not establish backend session');
    }
    $token = wp_remote_retrieve_cookie_value($response, 'bca_session');
    $body = json_decode(wp_remote_retrieve_body($response), true);
    $identity = $body['user'] ?? null;
    if (!is_string($token) || !preg_match('/^[A-Za-z0-9._-]+$/D', $token) ||
        !is_array($identity) || !isset($identity['id'], $identity['email']) || strtolower($identity['email']) !== $email) {
        bca_iso_clear();
        bca_iso_error(502, 'Backend identity mismatch');
    }
    $binding = bca_iso_binding($uid, wp_get_session_token(), $token, wp_salt('auth'));
    if (!bca_iso_cookie('bca_session', $token, time() + 7 * DAY_IN_SECONDS) ||
        !bca_iso_cookie('bca_wp_binding', $binding, time() + 7 * DAY_IN_SECONDS)) {
        bca_iso_clear();
        bca_iso_error(500, 'Could not establish session cookies');
    }
    bca_iso_no_cache();
    wp_send_json(['user' => $identity, 'nonce' => wp_create_nonce('bca_wordpress_auth'), 'email' => $email], 200);
}
// Reuse only a session bound to the current WordPress login. Never trust
// a browser-supplied identity or return a cached backend user.
function bca_iso_reusable_user($email) {
    $token = $_COOKIE['bca_session'] ?? '';
    if (!is_string($token) || !preg_match('/^[A-Za-z0-9._-]+$/D', $token) ||
        !bca_iso_matches(get_current_user_id(), wp_get_session_token(), $token, $_COOKIE['bca_wp_binding'] ?? '', wp_salt('auth'))) {
        bca_iso_clear();
        return null;
    }
    $backend = defined('BCA_BACKEND_URL') ? BCA_BACKEND_URL :
        (function_exists('bca_backend_url') ? bca_backend_url() : '');
    if (!is_string($backend) || wp_parse_url($backend, PHP_URL_SCHEME) !== 'https') {
        bca_iso_error(503, 'WordPress SSO configuration unavailable');
    }
    $response = wp_remote_get(rtrim($backend, '/') . '/auth/me', [
        'timeout' => 20, 'redirection' => 0, 'sslverify' => true,
        'headers' => ['Cookie' => 'bca_session=' . $token, 'Accept' => 'application/json'],
    ]);
    if (is_wp_error($response)) bca_iso_error(502, 'Backend session check unavailable');
    $status = wp_remote_retrieve_response_code($response);
    if ($status === 401) {
        bca_iso_clear();
        return null;
    }
    if ($status !== 200) bca_iso_error(502, 'Backend session check failed');
    $user = json_decode(wp_remote_retrieve_body($response), true);
    if (!is_array($user) || !isset($user['id'], $user['email']) ||
        !is_int($user['id']) || $user['id'] <= 0 || !is_string($user['email']) ||
        strtolower($user['email']) !== $email) {
        bca_iso_clear();
        bca_iso_error(401, 'Backend identity mismatch');
    }
    return $user;
}

function bca_iso_bootstrap($reuse) {
    bca_iso_require_login();
    $email = strtolower(trim(wp_get_current_user()->user_email));
    $result = ['nonce' => wp_create_nonce('bca_wordpress_auth'), 'email' => $email];
    if ($reuse) $result['user'] = bca_iso_reusable_user($email);
    wp_send_json($result, 200);
}

// Serve the frontend shell after WordPress login even when the app cookie is
// absent. The old integration otherwise redirects to a blocking legacy SSO
// callback before React can render. Protected API routes remain guarded.
add_action('template_redirect', function () {
    if (!get_query_var('bca_app') || !is_user_logged_in() ||
        !wp_get_session_token() || !empty($_COOKIE['bca_session']) ||
        !defined('BCA_PLUGIN_DIR') || !function_exists('bca_send_file')) return;

    $dist = realpath(BCA_PLUGIN_DIR . 'dist');
    if (!$dist) return;
    $requested = (string) get_query_var('bca_path');
    if ($requested !== '') {
        $candidate = realpath($dist . DIRECTORY_SEPARATOR . $requested);
        if ($candidate && is_file($candidate) &&
            strpos($candidate, $dist . DIRECTORY_SEPARATOR) === 0 &&
            strpos($requested, 'assets/') === 0) {
            bca_send_file($candidate);
            exit;
        }
    }
    $index = $dist . DIRECTORY_SEPARATOR . 'index.html';
    if (!is_file($index)) return;
    $html = file_get_contents($index);
    if (!is_string($html)) return;
    $html = str_replace('<head>', '<head><base href="' . esc_url(home_url('/app/')) .
        '"><meta name="bca-wp-nonce" content="' . esc_attr(wp_create_nonce('bca_wordpress_auth')) .
        '">', $html);
    bca_iso_no_cache();
    header('Content-Type: text/html; charset=utf-8');
    echo $html;
    exit;
}, -1);

add_action('init', function () {
    $path = bca_iso_path();
    if (bca_iso_private_path($path)) bca_iso_no_cache();
    if ($path === '/api/auth/wordpress/bootstrap') {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') bca_iso_error(405, 'Method not allowed');
        bca_iso_bootstrap(($_GET['reuse'] ?? '') === '1');
    }
    if ($path === '/api/auth/wordpress/session') bca_iso_exchange(($_GET['reuse'] ?? '') === '1');
    if ($path === '/api/auth/wordpress/logout') {
        bca_iso_require_post();
        wp_logout();
        bca_iso_clear();
        bca_iso_no_cache();
        wp_send_json(['message' => 'Logged out', 'loginUrl' => wp_login_url(home_url('/app/'))], 200);
    }
    // Keep legacy signed callback available for the existing app shell.
    // Its cookie is not trusted for protected API calls until secure exchange.
    if ($path === '/api/auth/wordpress/callback') {
        bca_iso_require_login();
        return;
    }
    if ($path === '/api' || strpos($path, '/api/') === 0) {
        bca_iso_require_login();
        // A modern frontend pins its API calls to its verified WP session.
        // A stale tab must never perform a request under a newly signed-in account.
        // Old frontend builds without this header retain the original binding guard.
        $nonce = $_SERVER['HTTP_X_BCA_WP_NONCE'] ?? null;
        if ($nonce !== null && (!is_string($nonce) || !wp_verify_nonce($nonce, 'bca_wordpress_auth'))) {
            bca_iso_error(401, 'Application tab session changed');
        }
        if (!bca_iso_matches(get_current_user_id(), wp_get_session_token(), $_COOKIE['bca_session'] ?? '', $_COOKIE['bca_wp_binding'] ?? '', wp_salt('auth'))) {
            bca_iso_clear();
            bca_iso_error(401, 'Application session does not match WordPress account');
        }
        if (in_array($path, ['/api/auth/login', '/api/auth/wordpress/exchange'], true)) {
            bca_iso_error(403, 'Use WordPress sign-in');
        }
    }
}, -100);

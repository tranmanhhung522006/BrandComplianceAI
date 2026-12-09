<?php
define('ABSPATH', __DIR__);
function wp_parse_url($url, $component = -1) { return parse_url($url, $component); }
function add_action(...$args) {}
require __DIR__ . '/../mu-plugins/bca-session-isolation.php';
function check($result, $message) { if (!$result) { fwrite(STDERR, $message . PHP_EOL); exit(1); } }
$key = 'test-only-key';
$binding = bca_iso_binding(1, 'wp-admin-session', 'admin-jwt', $key);
check(bca_iso_matches(1, 'wp-admin-session', 'admin-jwt', $binding, $key), 'Same user/session should match');
check(!bca_iso_matches(2, 'wp-maker-session', 'admin-jwt', $binding, $key), 'Maker must not reuse Admin token');
check(!bca_iso_matches(3, 'wp-checker-session', 'admin-jwt', $binding, $key), 'Checker must not reuse Admin token');
check(!bca_iso_matches(1, 'new-session', 'admin-jwt', $binding, $key), 'New WP session must not reuse old token');
check(!bca_iso_matches(1, 'wp-admin-session', 'changed-token', $binding, $key), 'Changed JWT must fail');
check(!bca_iso_matches(0, '', 'admin-jwt', $binding, $key), 'Logged out user must fail');
check(!bca_iso_matches(1, 'wp-admin-session', 'admin-jwt', '', $key), 'Unbound token must fail');
check(bca_iso_private_path('/api/auth/me') && bca_iso_private_path('/api/assets') && bca_iso_private_path('/app/') && bca_iso_private_path('/wp-login.php'), 'Private endpoints must not be cached');
check(bca_iso_private_path('/app/assets/123'), 'Asset details HTML must not be cached');
check(!bca_iso_private_path('/app/assets/index-abc.js'), 'Static hashed assets may remain cacheable');
// Report results after bootstrap tests so cookie headers remain writable.

// Exercise the fast bootstrap without real WordPress or a live backend.
class BcaTestResponse extends Exception {
    public $data;
    public $status;
    function __construct($data, $status) { $this->data = $data; $this->status = $status; }
}
define('BCA_BACKEND_URL', 'https://backend.example.test');
$GLOBALS['bca_test_user_id'] = 1;
$GLOBALS['bca_test_wp_token'] = 'wp-admin-session';
$GLOBALS['bca_test_backend_calls'] = 0;
$GLOBALS['bca_test_backend_status'] = 200;
$GLOBALS['bca_test_backend_email'] = 'admin@example.test';
function is_user_logged_in() { return $GLOBALS['bca_test_user_id'] > 0; }
function wp_get_session_token() { return $GLOBALS['bca_test_wp_token']; }
function wp_get_current_user() { return (object)['user_email' => 'admin@example.test', 'ID' => $GLOBALS['bca_test_user_id'], 'display_name' => 'Admin', 'user_login' => 'admin']; }
function get_current_user_id() { return $GLOBALS['bca_test_user_id']; }
function wp_create_nonce($action) { return 'fresh-test-nonce'; }
function wp_salt($scheme) { return 'test-only-key'; }
function wp_send_json($data, $status) { throw new BcaTestResponse($data, $status); }
function wp_remote_get($url, $args) {
    $GLOBALS['bca_test_backend_calls']++;
    check($url === 'https://backend.example.test/auth/me', 'Expected backend me endpoint');
    check($args['headers']['Cookie'] === 'bca_session=admin-jwt', 'Only the validated session token is forwarded');
    return ['status' => $GLOBALS['bca_test_backend_status'], 'body' => json_encode([
        'id' => 1, 'email' => $GLOBALS['bca_test_backend_email'],
        'campaignMemberships' => [], 'campaignsOwned' => [],
    ])];
}
function is_wp_error($response) { return false; }
function wp_remote_retrieve_response_code($response) { return $response['status']; }
function wp_remote_retrieve_body($response) { return $response['body']; }
function nocache_headers() {}
function do_action(...$args) {}
function is_ssl() { return true; }
function home_url($path = '') { return 'https://example.test' . $path; }
function bootstrap_result($reuse) {
    try { bca_iso_bootstrap($reuse); }
    catch (BcaTestResponse $response) { return $response; }
    throw new Exception('Expected JSON response');
}
function valid_test_cookies() {
    $_COOKIE = ['bca_session' => 'admin-jwt', 'bca_wp_binding' => bca_iso_binding(1, 'wp-admin-session', 'admin-jwt', 'test-only-key')];
}
valid_test_cookies();
$result = bootstrap_result(true);
check($result->status === 200 && $result->data['user']['email'] === 'admin@example.test', 'Verified session should be reused');
check($GLOBALS['bca_test_backend_calls'] === 1, 'Reuse needs exactly one backend identity lookup');
$result = bootstrap_result(false);
check(!array_key_exists('user', $result->data) && $GLOBALS['bca_test_backend_calls'] === 1, 'Legacy bootstrap remains lightweight');

$_COOKIE = [];
$result = bootstrap_result(true);
check($result->status === 200 && $result->data['user'] === null, 'Missing session must request exchange');
check($GLOBALS['bca_test_backend_calls'] === 1, 'Do not forward missing or unbound tokens');

valid_test_cookies();
$GLOBALS['bca_test_wp_token'] = 'different-wordpress-session';
$result = bootstrap_result(true);
check($result->data['user'] === null && $GLOBALS['bca_test_backend_calls'] === 1, 'Account/session switch must reject old cookie');
$GLOBALS['bca_test_wp_token'] = 'wp-admin-session';

valid_test_cookies();
$GLOBALS['bca_test_backend_status'] = 401;
$result = bootstrap_result(true);
check($result->status === 200 && $result->data['user'] === null && !isset($_COOKIE['bca_session']), 'Expired backend token requires exchange');

valid_test_cookies();
$GLOBALS['bca_test_backend_status'] = 503;
$result = bootstrap_result(true);
check($result->status === 502 && isset($_COOKIE['bca_session']), 'Upstream failure must not destroy valid binding or exchange unnecessarily');

valid_test_cookies();
$GLOBALS['bca_test_backend_status'] = 200;
$GLOBALS['bca_test_backend_email'] = 'another@example.test';
$result = bootstrap_result(true);
check($result->status === 401 && !isset($_COOKIE['bca_session']), 'Backend identity mismatch must fail closed');

// Test the combined POST: same nonce guard, no separate bootstrap or /me
// after a successful new exchange.
define('BCA_WORDPRESS_SSO_SECRET', 'test-exchange-secret');
define('DAY_IN_SECONDS', 86400);
function wp_verify_nonce($nonce, $action) { return $nonce === 'fresh-test-nonce' && $action === 'bca_wordpress_auth'; }
function wp_remote_post($url, $args) {
    $GLOBALS['bca_test_exchange_calls']++;
    check($url === 'https://backend.example.test/auth/wordpress/exchange', 'Expected signed exchange endpoint');
    $h = $args['headers'];
    check($h['X-BCA-WP-Email'] === 'admin@example.test', 'Exchange must use WP identity');
    check(hash_equals(hash_hmac('sha256', implode("\n", [$h['X-BCA-WP-Timestamp'], $h['X-BCA-WP-User-ID'], $h['X-BCA-WP-Email'], $h['X-BCA-WP-Name-B64']]), BCA_WORDPRESS_SSO_SECRET), $h['X-BCA-WP-Signature']), 'Exchange must be signed');
    return ['status' => 201, 'body' => json_encode(['user' => ['id' => 1, 'email' => 'admin@example.test', 'name' => 'Admin', 'campaignMemberships' => [], 'campaignsOwned' => [], 'canCreateCampaign' => true]])];
}
function wp_remote_retrieve_cookie_value($response, $name) { return $name === 'bca_session' ? 'new-jwt' : ''; }
function connect_result() {
    try { bca_iso_exchange(true); }
    catch (BcaTestResponse $response) { return $response; }
    throw new Exception('Expected JSON response');
}
$GLOBALS['bca_test_exchange_calls'] = 0;
$GLOBALS['bca_test_backend_calls'] = 0;
$GLOBALS['bca_test_backend_status'] = 200;
$GLOBALS['bca_test_backend_email'] = 'admin@example.test';
$_SERVER['REQUEST_METHOD'] = 'POST';
$_SERVER['HTTP_X_BCA_WP_NONCE'] = 'fresh-test-nonce';
valid_test_cookies();
$result = connect_result();
check($result->status === 200 && $result->data['nonce'] === 'fresh-test-nonce' && $result->data['user']['id'] === 1, 'Combined endpoint must return verified user and nonce');
check($GLOBALS['bca_test_backend_calls'] === 1 && $GLOBALS['bca_test_exchange_calls'] === 0, 'Bound session must not exchange again');
$_COOKIE = [];
$result = connect_result();
check($result->status === 200 && $result->data['user']['canCreateCampaign'] === true, 'New session must return authoritative permissions');
check($GLOBALS['bca_test_backend_calls'] === 1 && $GLOBALS['bca_test_exchange_calls'] === 1, 'Fresh session requires only exchange');
valid_test_cookies();
$GLOBALS['bca_test_backend_status'] = 401;
$result = connect_result();
check($result->status === 200 && $GLOBALS['bca_test_backend_calls'] === 2 && $GLOBALS['bca_test_exchange_calls'] === 2, 'Expired backend session must reconnect once');
$_SERVER['HTTP_X_BCA_WP_NONCE'] = 'stale-nonce';
$result = connect_result();
check($result->status === 403 && $GLOBALS['bca_test_backend_calls'] === 2 && $GLOBALS['bca_test_exchange_calls'] === 2, 'Stale nonce cannot query or exchange a session');

echo "Fast session bootstrap and combined connection tests passed.\n";

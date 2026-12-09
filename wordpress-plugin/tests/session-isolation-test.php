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
function wp_get_current_user() { return (object)['user_email' => 'admin@example.test']; }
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

echo "Fast session bootstrap tests passed.\n";

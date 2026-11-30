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
check(!bca_iso_private_path('/app/assets/index-abc.js'), 'Static hashed assets may remain cacheable');
echo "Session isolation and cache path tests passed.\n";

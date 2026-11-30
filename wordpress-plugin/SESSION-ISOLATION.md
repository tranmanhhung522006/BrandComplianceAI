# Session isolation rollout

- Existing hosting plugin is not replaced. The new MU plugin intercepts the root /api auth routes and binds API cookies to the current WordPress user and session. Assumes WordPress is installed at the domain root and backend URL is HTTPS.
- Verify the production plugin exposes BCA_BACKEND_URL and BCA_WORDPRESS_SSO_SECRET (or the existing helper functions) without printing the secrets. The new plugin fails closed if configuration is unavailable.
- Keep INET_AUTO_DEPLOY=false until manual deploy and three-account verification. The new frontend requires the MU plugin; deploy them together via iNET frontend CI/CD. Railway should deploy the backend no-store middleware independently.
- OneShield+ must respect no-store and bypass shared cache for /app HTML, /api/* and /wp-login.php; retain the brute-force rule. Upstream cache configuration is not controlled by this code. Do not use real user data until verified.
- Test: in separate browser profiles, log in as Admin, Maker and Checker; verify sidebar email, /api/auth/me, campaign membership, unauthorized operations; then switch accounts within one profile and check old API cookie is rejected. Inspect Cache-Control and absence of cache HIT on private URLs. Confirm no WAF blocks on normal login.
- Existing rollback mode restores frontend only and deliberately leaves session isolation active. Do not remove the MU plugin to bypass access controls; if deployment fails, investigate config/nonce/edge cache first. Old frontend needs a compatible WordPress nonce to reconnect.

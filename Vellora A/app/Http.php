<?php
declare(strict_types=1);

require_once __DIR__ . '/Store.php';
require_once __DIR__ . '/Commerce.php';
require_once __DIR__ . '/Cart.php';

final class Http
{
    public static function run(): void
    {
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header('Cross-Origin-Resource-Policy: same-origin');
        try {
            ini_set('session.use_strict_mode', '1');
            $preview = preg_match('/^\d+-[a-z0-9-]+\.e2b\.app$/i', $_SERVER['HTTP_HOST'] ?? '') === 1;
            $secure = $preview || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
                || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
            if ($preview) header_register_callback([self::class, 'partitionPreviewCookie']);
            session_start(['cookie_httponly' => true, 'cookie_samesite' => $preview ? 'None' : 'Lax', 'cookie_secure' => $secure]);
            $_SESSION['cartId'] ??= bin2hex(random_bytes(24));
            $action = $_GET['action'] ?? 'bootstrap';
            $store = new Store(getenv('VELLORA_DB_PATH') ?: dirname(__DIR__) . '/var/vellora.sqlite');
            $cart = new Cart($store, $_SESSION['cartId']);
            $commerce = new Commerce($store);
            $password = getenv('VELLORA_ADMIN_PASSWORD') ?: '';
            $authenticated = $password !== '' && hash_equals(hash('sha256', $password), $_SESSION['admin'] ?? '');
            if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'bootstrap') {
                $snapshot = $store->snapshot();
                if (($_GET['view'] ?? '') === 'admin') {
                    $result = ['authenticated' => $authenticated];
                    if ($authenticated) $result += $snapshot + ['seed' => Seed::data()];
                } else {
                    $result = array_intersect_key($snapshot['data'], array_flip(['products', 'categories', 'coupons', 'settings']));
                    $result['products'] = array_values(array_filter($result['products'], static fn(array $p): bool => ($p['status'] ?? 'active') !== 'draft'));
                    $result['settings'] = array_diff_key($result['settings'], array_flip(['adminName', 'adminRole', 'adminEmail']));
                    $result['cart'] = $cart->read();
                }
                header('Content-Type: application/javascript; charset=utf-8');
                echo 'window.VelloraState = ', json_encode($result, JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_INVALID_UTF8_SUBSTITUTE), ';';
                return;
            }
            if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new HttpError('Method not allowed.', 405);
            $input = self::input();
            if (in_array($action, ['admin-save', 'logout'], true) && !$authenticated) throw new HttpError('Sign in to Admin Studio first.', 401);
            $result = match ($action) {
                'cart' => $cart->save($input),
                'subscribe' => $commerce->subscribe($input),
                'checkout' => $cart->checkout($commerce, $input),
                'login' => self::login($input, $password, $store->snapshot()['data']['settings']['adminEmail'] ?? 'admin@vellora.com'),
                'logout' => self::logout(),
                'admin-save' => $store->updateAdmin((array) ($input['changes'] ?? []), (array) ($input['versions'] ?? [])),
                default => throw new HttpError('Not found.', 404),
            };
            self::json(['ok' => true, 'result' => $result]);
        } catch (HttpError $error) {
            self::json(['error' => $error->getMessage()], $error->getCode());
        } catch (Throwable $error) {
            error_log((string) $error);
            self::json(['error' => 'The store is unavailable. Please try again.'], 500);
        }
    }

    public static function partitionPreviewCookie(): void
    {
        $cookies = array_filter(headers_list(), static fn(string $header): bool => str_starts_with(strtolower($header), 'set-cookie:'));
        if (!$cookies) return;
        header_remove('Set-Cookie');
        foreach ($cookies as $cookie) {
            header(str_starts_with($cookie, 'Set-Cookie: ' . session_name() . '=') ? $cookie . '; Partitioned' : $cookie, false);
        }
    }

    private static function input(): array
    {
        if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json'
            || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') throw new HttpError('Expected a same-origin JSON request.', 415);
        $raw = file_get_contents('php://input', false, null, 0, 4000001);
        if (strlen($raw) > 4000000) throw new HttpError('Request too large.', 413);
        try {
            $input = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new HttpError('Invalid JSON request.', 400);
        }
        if (!is_array($input)) throw new HttpError('Invalid request.', 400);
        return $input;
    }

    private static function login(array $input, string $password, string $email): void
    {
        if ($password === '') throw new HttpError('Admin access has not been configured.', 503);
        if (!is_string($input['password'] ?? null) || !is_string($input['email'] ?? null)
            || strcasecmp($email, trim($input['email'])) !== 0 || !hash_equals($password, $input['password'])) {
            throw new HttpError('Incorrect email or passcode.', 401);
        }
        session_regenerate_id(true);
        $_SESSION['admin'] = hash('sha256', $password);
    }

    private static function logout(): void
    {
        unset($_SESSION['admin']);
        session_regenerate_id(true);
    }

    private static function json(array $data, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    }
}

<?php
declare(strict_types=1);

require_once __DIR__ . '/Seed.php';

final class Store
{
    public const GROUPS = ['products', 'categories', 'orders', 'coupons', 'subscribers', 'settings', 'activity', 'customersExtra'];
    private PDO $db;

    public function __construct(string $path)
    {
        $dir = dirname($path);
        if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
            throw new RuntimeException('Cannot create data directory.');
        }
        $this->db = new PDO('sqlite:' . $path, options: [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $this->db->exec('PRAGMA busy_timeout = 5000');
        $this->db->exec('CREATE TABLE IF NOT EXISTS collections (name TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)');
        $this->db->exec('CREATE TABLE IF NOT EXISTS carts (id TEXT PRIMARY KEY, payload TEXT NOT NULL)');
        if (!$this->db->query('SELECT 1 FROM collections LIMIT 1')->fetchColumn()) {
            $this->transaction(function (): void {
                if (!$this->db->query('SELECT 1 FROM collections LIMIT 1')->fetchColumn()) {
                    $this->write(Seed::data());
                }
            });
        }
    }

    public function transaction(callable $action): mixed
    {
        $this->db->exec('BEGIN IMMEDIATE');
        try {
            $result = $action();
            $this->db->exec('COMMIT');
            return $result;
        } catch (Throwable $error) {
            $this->db->exec('ROLLBACK');
            throw $error;
        }
    }

    public function snapshot(): array
    {
        $data = $versions = [];
        foreach ($this->db->query('SELECT name, payload, revision FROM collections') as $row) {
            $data[$row['name']] = json_decode($row['payload'], true, 512, JSON_THROW_ON_ERROR);
            $versions[$row['name']] = (int) $row['revision'];
        }
        return ['data' => $data, 'versions' => $versions];
    }

    public function write(array $data): void
    {
        $stmt = $this->db->prepare('INSERT INTO collections(name, payload) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET payload = excluded.payload, revision = revision + 1');
        foreach ($data as $name => $rows) {
            $stmt->execute([$name, json_encode($rows, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE)]);
        }
    }

    public function readCart(string $id): array
    {
        $stmt = $this->db->prepare('SELECT payload FROM carts WHERE id = ?');
        $stmt->execute([$id]);
        $json = $stmt->fetchColumn();
        return $json ? json_decode($json, true, 512, JSON_THROW_ON_ERROR) : ['items' => [], 'couponCode' => ''];
    }

    public function writeCart(string $id, array $cart): void
    {
        if (!$cart['items'] && !$cart['couponCode']) {
            $this->db->prepare('DELETE FROM carts WHERE id = ?')->execute([$id]);
            return;
        }
        $this->db->prepare('INSERT INTO carts(id, payload) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload')
            ->execute([$id, json_encode($cart, JSON_THROW_ON_ERROR)]);
    }

    public function updateAdmin(array $changes, array $versions): array
    {
        return $this->transaction(function () use ($changes, $versions): array {
            $current = $this->snapshot()['versions'];
            foreach ($changes as $name => $rows) {
                if (!in_array($name, self::GROUPS, true) || !is_array($rows)
                    || ($name !== 'settings' && !array_is_list($rows))) {
                    throw new HttpError('Invalid collection.', 422);
                }
                if (($current[$name] ?? null) !== ($versions[$name] ?? -1)) {
                    throw new HttpError('Store data changed. Reload Admin Studio and retry.', 409);
                }
                self::validateCollection($name, $rows);
            }
            $this->write($changes);
            return $this->snapshot();
        });
    }
    private static function validateCollection(string $name, array $rows): void
    {
        if ($name === 'settings') {
            if (array_is_list($rows) || (isset($rows['adminEmail']) && !filter_var($rows['adminEmail'], FILTER_VALIDATE_EMAIL))
                || (isset($rows['payments']) && !is_array($rows['payments']))) {
                throw new HttpError('Invalid store settings.', 422);
            }
            foreach (['shippingFee', 'freeShippingFrom'] as $key) {
                if (isset($rows[$key]) && (!is_numeric($rows[$key]) || $rows[$key] < 0)) {
                    throw new HttpError('Invalid delivery settings.', 422);
                }
            }
            return;
        }
        $key = $name === 'categories' ? 'slug' : 'id';
        $seen = [];
        foreach ($rows as $row) {
            $id = $row[$key] ?? null;
            if (!is_array($row) || !is_string($id) || $id === '' || strlen($id) > 160 || isset($seen[$id])) {
                throw new HttpError('Invalid or duplicate record in ' . $name . '.', 422);
            }
            $seen[$id] = true;
            $valid = match ($name) {
                'products' => is_string($row['name'] ?? null) && is_string($row['category'] ?? null)
                    && is_numeric($row['price'] ?? null) && $row['price'] >= 0
                    && is_int($row['stock'] ?? null) && $row['stock'] >= 0 && is_array($row['images'] ?? null),
                'categories' => is_string($row['name'] ?? null),
                'orders' => is_array($row['items'] ?? null) && is_numeric($row['total'] ?? null),
                'coupons' => is_string($row['code'] ?? null) && in_array($row['type'] ?? null, ['fixed', 'percent', 'shipping'], true),
                'subscribers' => is_string($row['email'] ?? null),
                default => true,
            };
            if (!$valid) throw new HttpError('Invalid record in ' . $name . '.', 422);
        }
    }
}

final class HttpError extends RuntimeException {}

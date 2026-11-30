<?php
declare(strict_types=1);

final class Cart
{
    public function __construct(private Store $store, private string $sessionId) {}

    public function read(): array
    {
        return $this->store->readCart($this->sessionId);
    }

    public function save(array $input): void
    {
        $items = $input['items'] ?? null;
        $code = $input['couponCode'] ?? '';
        if (!is_array($items) || !array_is_list($items) || count($items) > 200 || !is_string($code) || strlen($code) > 80) {
            throw new HttpError('Invalid cart.', 422);
        }
        $clean = [];
        foreach ($items as $line) {
            $id = $line['id'] ?? null;
            $qty = $line['qty'] ?? null;
            if (!is_string($id) || $id === '' || strlen($id) > 160 || !is_int($qty) || $qty < 1 || $qty > 99 || isset($clean[$id])) {
                throw new HttpError('Invalid cart item.', 422);
            }
            $clean[$id] = ['id' => $id, 'qty' => $qty];
        }
        $this->store->writeCart($this->sessionId, ['items' => array_values($clean), 'couponCode' => strtoupper(trim($code))]);
    }

    public function checkout(Commerce $commerce, array $input): array
    {
        return $this->store->transaction(function () use ($commerce, $input): array {
            $cart = $this->read();
            if ($cart['items'] !== ($input['expectedItems'] ?? null) || $cart['couponCode'] !== ($input['expectedCoupon'] ?? null)) {
                throw new HttpError('Your cart changed. Reload checkout and review your order.', 409);
            }
            $order = $commerce->checkout($cart + $input);
            $this->save(['items' => []]);
            return $order;
        });
    }
}

<?php
declare(strict_types=1);

final class Commerce
{
    public function __construct(private Store $store) {}

    public function subscribe(array $input): void
    {
        $email = strtolower(self::text($input, 'email', 254));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new HttpError('Enter a valid email address.', 422);
        $this->store->transaction(function () use ($email): void {
            $rows = $this->store->snapshot()['data']['subscribers'];
            foreach ($rows as $row) if (strtolower($row['email']) === $email) return;
            array_unshift($rows, ['id' => self::id('sub'), 'email' => $email, 'source' => 'Storefront Footer', 'date' => gmdate('Y-m-d'), 'status' => 'Subscribed']);
            $this->store->write(['subscribers' => $rows]);
        });
    }

    public function checkout(array $input): array
    {
        $name = self::text($input, 'fullName', 120);
        $phone = self::text($input, 'phone', 20);
        $address = self::text($input, 'address', 500);
        $city = self::text($input, 'city', 100);
        $payment = self::text($input, 'payment', 40);
        $code = strtoupper(self::text($input, 'couponCode', 80));
        if (!$name || !$address || !$city || !preg_match('/^[0-9+ -]{7,20}$/D', $phone)
            || !preg_match('/\d{7}/', preg_replace('/\D/', '', $phone)) || ($input['terms'] ?? null) !== 'on') {
            throw new HttpError('Check your contact details and accept the terms.', 422);
        }
        $requested = $input['items'] ?? null;
        if (!is_array($requested) || !$requested || count($requested) > 200) throw new HttpError('Your cart is empty or invalid.', 422);
        $quantities = [];
        foreach ($requested as $line) {
            $id = $line['id'] ?? null;
            $qty = $line['qty'] ?? null;
            if (!is_string($id) || !is_int($qty) || $qty < 1 || $qty > 99 || isset($quantities[$id])) {
                throw new HttpError('Invalid cart item.', 422);
            }
            $quantities[$id] = $qty;
        }
        // Cart::checkout holds the write transaction for inventory, order and cart.
        $data = $this->store->snapshot()['data'];
        $products = $data['products'];
        $coupons = $data['coupons'];
        $settings = $data['settings'];
        $payments = ['Cash on Delivery' => 'cod', 'bKash' => 'bkash', 'Nagad' => 'nagad', 'Card on Delivery' => 'cardOnDelivery'];
        if (!isset($payments[$payment]) || !($settings['payments'][$payments[$payment]] ?? true)) {
            throw new HttpError('Choose an available payment method.', 422);
        }
        $items = [];
        $subtotal = 0;
        foreach ($products as &$product) {
            if (!isset($quantities[$product['id']])) continue;
            $qty = $quantities[$product['id']];
            if (($product['status'] ?? 'active') !== 'active' || ($product['stock'] ?? 0) < $qty) {
                throw new HttpError('Not enough stock for ' . $product['name'] . '. Update your cart and retry.', 409);
            }
            $price = round(max(0, (float) $product['price']), 2);
            $subtotal += $price * $qty;
            $items[] = array_intersect_key($product, array_flip(['id', 'name', 'category', 'categoryName']))
                + ['price' => $price, 'qty' => $qty, 'image' => $product['images'][0] ?? ''];
            $product['stock'] -= $qty;
            if (!$product['stock']) $product['status'] = 'out-of-stock';
        }
        unset($product);
        if (count($items) !== count($quantities)) throw new HttpError('An item is no longer available. Update your cart.', 409);
        $subtotal = round($subtotal, 2);
        $shipping = $subtotal >= ($settings['freeShippingFrom'] ?? 5000) ? 0 : max(0, (float) ($settings['shippingFee'] ?? 120));
        $discount = 0;
        if ($code !== '') {
            $applied = false;
            foreach ($coupons as &$coupon) {
                if (strtoupper($coupon['code']) !== $code || empty($coupon['active'])
                    || (!empty($coupon['expires']) && $coupon['expires'] < gmdate('Y-m-d'))
                    || (!empty($coupon['maxUses']) && ($coupon['used'] ?? 0) >= $coupon['maxUses'])
                    || $subtotal < ($coupon['minOrder'] ?? 0)) continue;
                $value = max(0, (float) ($coupon['value'] ?? 0));
                if ($coupon['type'] === 'shipping') $shipping = 0;
                if ($coupon['type'] === 'fixed') $discount = min($subtotal, $value);
                if ($coupon['type'] === 'percent') $discount = min($subtotal, round($subtotal * $value / 100));
                $coupon['used'] = (int) ($coupon['used'] ?? 0) + 1;
                $applied = true;
                break;
            }
            unset($coupon);
            if (!$applied) throw new HttpError('The promo code is no longer available. Remove it or try another code.', 409);
        }
        $order = [
            'id' => self::id('VL'), 'date' => gmdate(DATE_ATOM), 'customerName' => $name,
            'phone' => $phone, 'address' => $address, 'city' => $city, 'email' => '',
            'postal' => self::text($input, 'postal', 30), 'notes' => self::text($input, 'notes', 1000),
            'transactionNote' => self::text($input, 'transactionNote', 120), 'payment' => $payment,
            'paymentStatus' => 'Unpaid', 'status' => 'Pending', 'couponCode' => $code,
            'items' => $items, 'subtotal' => $subtotal, 'discount' => $discount, 'shipping' => $shipping,
            'total' => round($subtotal - $discount + $shipping, 2), 'adminNote' => 'Placed via Vellora Storefront Checkout',
        ];
        array_unshift($data['orders'], $order);
        array_unshift($data['activity'], ['id' => self::id('act'), 'type' => 'order', 'title' => 'New storefront order ' . $order['id'], 'detail' => $name . ' · ৳' . $order['total'], 'actor' => 'Storefront', 'time' => $order['date']]);
        $this->store->write(['products' => $products, 'orders' => $data['orders'], 'activity' => array_slice($data['activity'], 0, 150)] + ($code !== '' ? ['coupons' => $coupons] : []));
        return array_intersect_key($order, array_flip(['id', 'total', 'payment'])) + ['count' => array_sum($quantities)];
    }

    private static function text(array $input, string $key, int $limit): string
    {
        $value = $input[$key] ?? '';
        if (!is_string($value) || strlen($value) > $limit) throw new HttpError('Invalid value for ' . $key . '.', 422);
        return trim($value);
    }

    private static function id(string $prefix): string
    {
        return $prefix . '-' . strtoupper(bin2hex(random_bytes(8)));
    }
}

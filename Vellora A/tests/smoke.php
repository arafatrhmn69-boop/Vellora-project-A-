<?php
declare(strict_types=1);

require_once __DIR__ . '/../app/Http.php';

function check(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

function expectError(int $status, callable $operation): void
{
    try {
        $operation();
    } catch (HttpError $error) {
        check($error->getCode() === $status, $error->getMessage());
        return;
    }
    throw new RuntimeException('Expected HTTP ' . $status);
}

$path = tempnam(sys_get_temp_dir(), 'vellora-');
try {
    $store = new Store($path);
    $commerce = new Commerce($store);
    $cart = new Cart($store, 'test-session');
    $initial = $store->snapshot();
    check(count($initial['data']['products']) === 135, 'Expected original products');
    check(count($initial['data']['categories']) === 11, 'Expected original categories');

    $products = $initial['data']['products'];
    $products[0] = array_replace($products[0], ['price' => 2500, 'stock' => 2, 'status' => 'active']);
    $coupons = $initial['data']['coupons'];
    $coupons[0]['expires'] = '2099-12-31';
    $saved = $store->updateAdmin(['products' => $products, 'coupons' => $coupons], $initial['versions']);
    expectError(409, fn() => $store->updateAdmin(['products' => []], $initial['versions']));
    $line = ['id' => $products[0]['id'], 'qty' => 1];
    $cart->save(['items' => [$line], 'couponCode' => 'VELLORA10']);
    check((new Cart(new Store($path), 'test-session'))->read()['items'] === [$line], 'Cart should persist');
    check(!(new Cart($store, 'other-session'))->read()['items'], 'Carts should be isolated');

    $form = ['fullName' => 'Test Shopper', 'address' => 'Test address', 'city' => 'Dhaka', 'phone' => '01711009842',
        'payment' => 'bKash', 'transactionNote' => 'unverified', 'terms' => 'on', 'total' => 1, 'paymentStatus' => 'Paid'];
    expectError(409, fn() => $cart->checkout($commerce, $form + ['expectedItems' => [], 'expectedCoupon' => 'VELLORA10']));
    $order = $cart->checkout($commerce, $form + ['expectedItems' => [$line], 'expectedCoupon' => 'VELLORA10']);
    $after = $store->snapshot()['data'];
    check($order['total'] === 2370.0, 'Total must use server price, discount and delivery');
    check($after['orders'][0]['id'] === $order['id'] && $after['orders'][0]['paymentStatus'] === 'Unpaid', 'Order must persist without marking unverified payment paid');
    check($after['products'][0]['stock'] === 1 && $after['coupons'][0]['used'] === $coupons[0]['used'] + 1, 'Stock and redemption must update');
    check($cart->read() === ['items' => [], 'couponCode' => ''], 'Cart must be empty after successful checkout');
    expectError(409, fn() => $store->updateAdmin(['products' => $products], $saved['versions']));

    $line['qty'] = 2;
    $cart->save(['items' => [$line], 'couponCode' => 'VELLORA10']);
    expectError(409, fn() => $cart->checkout($commerce, $form + ['expectedItems' => [$line], 'expectedCoupon' => 'VELLORA10']));
    check($after === $store->snapshot()['data'] && $cart->read()['items'] === [$line], 'Rejected checkout must leave all data untouched');

    $commerce->subscribe(['email' => 'Test-Shopper@example.com']);
    $commerce->subscribe(['email' => 'test-shopper@example.com']);
    check(count($store->snapshot()['data']['subscribers']) === count($initial['data']['subscribers']) + 1, 'Subscriptions must be case-insensitively deduplicated');
    echo "SQLite smoke tests passed.\n";
} finally {
    unset($store, $commerce, $cart);
    unlink($path);
}

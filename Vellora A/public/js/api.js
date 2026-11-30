/* Same-origin JSON transport for the PHP backend. */
window.VelloraAPI = {
  async post(action, data = {}) {
    const response = await fetch("api.php?action=" + encodeURIComponent(action), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "The store could not save your changes.");
    return body.result;
  }
};
const store = window.VelloraState || {};
window.VELLORA_PRODUCTS = store.products || (store.data && store.data.products) || [];
window.VELLORA_CATEGORIES = store.categories || (store.data && store.data.categories) || [];
window.products = window.VELLORA_PRODUCTS;

/**
 * Cart math and Shopify cart-permalink builder.
 * Works in the browser as window.MMC and in Node via require().
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.MMC = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const VARIANT_ID = /^\d{8,20}$/;

  function clampQty(value) {
    const qty = Math.floor(Number(value));
    if (!Number.isFinite(qty) || qty < 1) return 1;
    if (qty > 9) return 9;
    return qty;
  }

  function formatMoney(cents) {
    const amount = Number(cents) / 100;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);
  }

  function normalizeDomain(input) {
    return String(input || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .replace(/\.$/, "")
      .toLowerCase();
  }

  function isDomain(value) {
    return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(
      value
    );
  }

  function isVariantId(value) {
    return VARIANT_ID.test(String(value || "").trim());
  }

  function priceCart(items, catalog, taxRate) {
    const missing = [];
    const lines = [];
    for (const item of items || []) {
      const product = (catalog || []).find((entry) => entry.id === item.id);
      if (!product) {
        missing.push(item.id);
        continue;
      }
      const qty = clampQty(item.qty);
      lines.push({
        product,
        qty,
        lineSubtotal: product.priceCents * qty,
        lineShipping: product.shippingCents * qty,
      });
    }
    const subtotal = lines.reduce((sum, line) => sum + line.lineSubtotal, 0);
    const shipping = lines.reduce((sum, line) => sum + line.lineShipping, 0);
    const taxable = subtotal + shipping;
    const tax = Math.round(taxable * taxRate);
    const total = subtotal + shipping + tax;
    const freight = lines.some((line) => line.product.shippingMethod === "freight");
    return { lines, missing, subtotal, shipping, taxable, tax, total, freight };
  }

  function shopifyStatus(config, lines) {
    const domain = normalizeDomain(config && config.shopifyStoreDomain);
    const reasons = [];
    if (!domain || !isDomain(domain)) {
      reasons.push("Add shopify.storeDomain in site.config.mjs (for example your-store.myshopify.com).");
    }
    if (!lines || !lines.length) {
      reasons.push("The cart is empty.");
    }
    for (const line of lines || []) {
      if (!isVariantId(line.product.shopifyVariantId)) {
        reasons.push(
          `${line.product.role} (${line.product.brand}) needs a numeric shopifyVariantId in data/products.json.`
        );
      }
    }
    return { ok: reasons.length === 0, domain, reasons };
  }

  function buildCartPermalink({ domain, lines, customer, brandName, reference, totals }) {
    const host = normalizeDomain(domain) || "YOUR-STORE.myshopify.com";
    const path = (lines || [])
      .map((line) => {
        const id = isVariantId(line.product.shopifyVariantId)
          ? String(line.product.shopifyVariantId).trim()
          : "VARIANT_ID";
        return `${id}:${line.qty}`;
      })
      .join(",");
    const params = new URLSearchParams();
    const ship = customer || {};
    if (ship.email) params.set("checkout[email]", ship.email);
    if (ship.firstName) params.set("checkout[shipping_address][first_name]", ship.firstName);
    if (ship.lastName) params.set("checkout[shipping_address][last_name]", ship.lastName);
    if (ship.address1) params.set("checkout[shipping_address][address1]", ship.address1);
    if (ship.address2) params.set("checkout[shipping_address][address2]", ship.address2);
    if (ship.city) params.set("checkout[shipping_address][city]", ship.city);
    if (ship.zip) params.set("checkout[shipping_address][zip]", ship.zip);
    if (ship.phone) params.set("checkout[shipping_address][phone]", ship.phone);
    params.set("checkout[shipping_address][province]", "MA");
    params.set("checkout[shipping_address][country]", "United States");
    if (reference) params.set("attributes[Catalog reference]", reference);
    if (ship.phone) params.set("attributes[Phone]", ship.phone);
    params.set("attributes[Catalog source]", brandName || "Mass Mailbox Co.");
    if (totals) {
      params.set("attributes[Estimated subtotal]", formatMoney(totals.subtotal));
      params.set("attributes[Estimated shipping]", formatMoney(totals.shipping));
      params.set("attributes[Estimated MA tax]", formatMoney(totals.tax));
      params.set("attributes[Estimated total]", formatMoney(totals.total));
    }
    const note = [
      `${brandName || "Catalog"} handoff ${reference || ""}`.trim() + ".",
      "Drop-ship to the customer.",
      "Final tax and shipping are calculated in Shopify.",
      ship.note ? `Note: ${ship.note}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    params.set("note", note);
    return `https://${host}/cart/${path}?${params.toString()}`;
  }

  function isMaZip(value) {
    return /^(0[12]\d{3}|055\d{2})$/.test(String(value || "").trim());
  }

  return {
    clampQty,
    formatMoney,
    normalizeDomain,
    isDomain,
    isVariantId,
    priceCart,
    shopifyStatus,
    buildCartPermalink,
    isMaZip,
  };
});

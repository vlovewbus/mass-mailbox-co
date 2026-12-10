(function () {
  var CART_KEY = "mmc.cart.v1";
  var HANDOFF_KEY = "mmc.handoff";
  var LEAD_KEY = "mmc.installer.v1";

  function readJson(id, fallback) {
    var node = document.getElementById(id);
    if (!node) return fallback;
    try {
      return JSON.parse(node.textContent);
    } catch (error) {
      return fallback;
    }
  }

  var config = readJson("mmc-config", {});
  var catalog = readJson("mmc-catalog", []);

  function loadCart() {
    try {
      var raw = JSON.parse(localStorage.getItem(CART_KEY) || '{"items":[]}');
      var items = Array.isArray(raw.items) ? raw.items : [];
      return items
        .filter(function (item) { return item && typeof item.id === "string"; })
        .map(function (item) { return { id: item.id, qty: MMC.clampQty(item.qty) }; });
    } catch (error) {
      return [];
    }
  }

  function countItems(items) {
    return items.reduce(function (sum, item) { return sum + item.qty; }, 0);
  }

  function announce(message) {
    var live = document.getElementById("live");
    if (live) live.textContent = message;
  }

  function updateCount(items) {
    var count = countItems(items);
    document.querySelectorAll("[data-cart-count]").forEach(function (node) {
      node.textContent = String(count);
    });
    var link = document.getElementById("cart-link");
    if (link) {
      link.setAttribute("aria-label", "Cart, " + count + (count === 1 ? " item" : " items"));
    }
    return count;
  }

  function saveCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify({ items: items }));
    return updateCount(items);
  }

  function addItem(id, qty) {
    var items = loadCart();
    var found = items.find(function (item) { return item.id === id; });
    var addQty = MMC.clampQty(qty || 1);
    if (found) found.qty = MMC.clampQty(found.qty + addQty);
    else items.push({ id: id, qty: addQty });
    var count = saveCart(items);
    var product = catalog.find(function (entry) { return entry.id === id; });
    announce("Added " + addQty + " " + (product ? product.role : "item") + " to the cart. Cart has " + count + (count === 1 ? " item." : " items."));
    return count;
  }

  function initNav() {
    var button = document.getElementById("menu-button");
    var panel = document.getElementById("mobile-nav");
    var main = document.getElementById("content");
    var footer = document.querySelector(".site-footer");
    if (!button || !panel) return;

    function setOpen(open) {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.classList.toggle("nav-open", open);
      if (main) main.inert = open;
      if (footer) footer.inert = open;
      if (open) {
        var first = panel.querySelector("a");
        if (first) first.focus();
      }
    }

    button.addEventListener("click", function () {
      var open = panel.hidden;
      setOpen(open);
      if (!open) button.focus();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !panel.hidden) {
        setOpen(false);
        button.focus();
      }
    });
  }

  function initAddButtons() {
    document.querySelectorAll("[data-add]").forEach(function (button) {
      button.addEventListener("click", function () {
        addItem(button.getAttribute("data-add"), 1);
        button.textContent = "Added";
        window.setTimeout(function () { button.textContent = "Add to cart"; }, 1200);
      });
    });
    var qtyInput = document.getElementById("qty");
    var down = document.getElementById("qty-down");
    var up = document.getElementById("qty-up");
    if (qtyInput && down && up) {
      down.addEventListener("click", function () {
        qtyInput.value = String(MMC.clampQty(Number(qtyInput.value) - 1));
      });
      up.addEventListener("click", function () {
        qtyInput.value = String(MMC.clampQty(Number(qtyInput.value) + 1));
      });
    }
    var form = document.getElementById("add-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var qtyInput = document.getElementById("qty");
      var qty = qtyInput ? MMC.clampQty(qtyInput.value) : 1;
      addItem(document.body.getAttribute("data-product-id"), qty);
      var status = document.getElementById("add-status");
      if (status) status.textContent = "Added to your cart. You can keep shopping or go to the cart.";
    });
  }

  function initShop() {
    var grid = document.getElementById("product-grid");
    if (!grid) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".product-card"));
    var state = { category: "all", size: "all", material: "all", lockable: "all", sort: "catalog" };
    var allowed = {
      category: ["all", "standard", "large", "locking", "decorative", "posts", "accessories"],
      size: ["all", "standard", "large", "xl", "accessory"],
      lockable: ["all", "yes", "no"],
      sort: ["catalog", "price-asc", "price-desc"]
    };
    var params = new URLSearchParams(window.location.search);
    ["category", "size", "material", "lockable", "sort"].forEach(function (key) {
      var value = params.get(key);
      if (!value) return;
      if (allowed[key] && allowed[key].indexOf(value) === -1) return;
      state[key] = value;
    });

    function writeUrl() {
      var next = new URLSearchParams();
      Object.keys(state).forEach(function (key) {
        var skip = (key === "sort" && state[key] === "catalog") || state[key] === "all";
        if (!skip && state[key]) next.set(key, state[key]);
      });
      var query = next.toString();
      history.replaceState(null, "", query ? window.location.pathname + "?" + query : window.location.pathname);
    }

    function apply() {
      cards.forEach(function (card) {
        var ok = (state.category === "all" || card.dataset.category === state.category) &&
          (state.size === "all" || card.dataset.size === state.size) &&
          (state.material === "all" || card.dataset.material === state.material) &&
          (state.lockable === "all" || ((state.lockable === "yes") === (card.dataset.lockable === "true")));
        card.hidden = !ok;
      });
      var visible = cards.filter(function (card) { return !card.hidden; });
      var hidden = cards.filter(function (card) { return card.hidden; });
      visible.sort(function (a, b) {
        if (state.sort === "price-asc" || state.sort === "price-desc") {
          var diff = Number(a.dataset.price) - Number(b.dataset.price);
          return state.sort === "price-desc" ? -diff : diff;
        }
        return Number(a.dataset.order) - Number(b.dataset.order);
      });
      visible.concat(hidden).forEach(function (card) { grid.appendChild(card); });
      var count = document.getElementById("filter-count");
      if (count) count.textContent = "Showing " + visible.length + " of " + cards.length + " sample listings.";
      var empty = document.getElementById("filter-empty");
      if (empty) empty.hidden = visible.length !== 0;
      document.querySelectorAll("[data-category-chip]").forEach(function (chip) {
        chip.setAttribute("aria-pressed", chip.getAttribute("data-category-chip") === state.category ? "true" : "false");
      });
    }

    document.querySelectorAll("[data-category-chip]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        state.category = chip.getAttribute("data-category-chip");
        writeUrl();
        apply();
      });
    });

    function bindSelect(id, key) {
      var select = document.getElementById(id);
      if (!select) return;
      var values = Array.prototype.map.call(select.options, function (option) { return option.value; });
      if (values.indexOf(state[key]) === -1) state[key] = values[0] || "all";
      select.value = state[key];
      select.addEventListener("change", function () {
        state[key] = select.value;
        writeUrl();
        apply();
      });
    }
    bindSelect("size-filter", "size");
    bindSelect("material-filter", "material");
    bindSelect("sort", "sort");

    document.querySelectorAll('input[name="lockable"]').forEach(function (input) {
      if (input.value === state.lockable) input.checked = true;
      input.addEventListener("change", function () {
        if (!input.checked) return;
        state.lockable = input.value;
        writeUrl();
        apply();
      });
    });

    var clear = document.getElementById("clear-filters");
    if (clear) {
      clear.addEventListener("click", function () {
        state.category = "all";
        state.size = "all";
        state.material = "all";
        state.lockable = "all";
        state.sort = "catalog";
        var size = document.getElementById("size-filter");
        var material = document.getElementById("material-filter");
        var sort = document.getElementById("sort");
        if (size) size.value = "all";
        if (material) material.value = "all";
        if (sort) sort.value = "catalog";
        var allLock = document.querySelector('input[name="lockable"][value="all"]');
        if (allLock) allLock.checked = true;
        writeUrl();
        apply();
      });
    }
    apply();
  }

  function lineNode(line) {
    var article = document.createElement("article");
    article.className = "cart-line";
    var title = document.createElement("h2");
    title.textContent = line.product.role;
    var meta = document.createElement("p");
    meta.className = "sample-line";
    meta.textContent = line.product.name + " · " + line.product.brand;
    var price = document.createElement("p");
    price.className = "price";
    price.textContent = MMC.formatMoney(line.lineSubtotal);
    var ship = document.createElement("p");
    ship.textContent = "Shipping " + MMC.formatMoney(line.lineShipping) + " · " + (line.product.shippingMethod === "freight" ? "Freight placeholder" : "Parcel placeholder");
    var qty = document.createElement("div");
    qty.className = "qty";
    var dec = document.createElement("button");
    dec.type = "button";
    dec.id = "dec-" + line.product.id;
    dec.textContent = "−";
    dec.setAttribute("aria-label", "Decrease quantity of " + line.product.role);
    dec.disabled = line.qty <= 1;
    var input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.max = "9";
    input.value = String(line.qty);
    input.id = "qty-" + line.product.id;
    input.setAttribute("aria-label", "Quantity of " + line.product.role);
    var inc = document.createElement("button");
    inc.type = "button";
    inc.id = "inc-" + line.product.id;
    inc.textContent = "+";
    inc.setAttribute("aria-label", "Increase quantity of " + line.product.role);
    inc.disabled = line.qty >= 9;
    qty.append(dec, input, inc);
    var remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button button-secondary";
    remove.textContent = "Remove";
    remove.id = "remove-" + line.product.id;
    var copy = document.createElement("div");
    copy.append(title, meta, price, ship, qty, remove);
    article.append(copy);

    function commit(nextQty, focus) {
      var items = loadCart().filter(function (item) { return item.id !== line.product.id; });
      if (nextQty > 0) items.push({ id: line.product.id, qty: MMC.clampQty(nextQty) });
      saveCart(items);
      renderCart(focus);
    }
    dec.addEventListener("click", function () { commit(line.qty - 1, dec.id); });
    inc.addEventListener("click", function () { commit(line.qty + 1, inc.id); });
    input.addEventListener("change", function () { commit(MMC.clampQty(input.value), input.id); });
    remove.addEventListener("click", function () {
      commit(0, null);
      announce(line.product.role + " removed from the cart.");
    });
    return article;
  }

  function totalsNode(priced) {
    var dl = document.createElement("dl");
    dl.className = "totals";
    [
      ["Subtotal", priced.subtotal, "money-subtotal", ""],
      ["Shipping", priced.shipping, "money-shipping", ""],
      [config.taxLabel || "Estimated MA sales tax (6.25%)", priced.tax, "money-tax", ""],
      ["Estimated total", priced.total, "money-total", "total-row"]
    ].forEach(function (row) {
      var wrap = document.createElement("div");
      if (row[3]) wrap.className = row[3];
      var dt = document.createElement("dt");
      dt.textContent = row[0];
      var dd = document.createElement("dd");
      dd.id = row[2];
      dd.textContent = MMC.formatMoney(row[1]);
      wrap.append(dt, dd);
      dl.append(wrap);
    });
    return dl;
  }

  function shippingNote(priced) {
    var note = document.createElement("p");
    note.className = "muted";
    note.textContent = priced.freight
      ? "Shipping is its own line and includes a placeholder freight amount. Massachusetts sales tax at 6.25% is estimated on merchandise plus shipping. Shopify calculates the final tax and shipping."
      : "Shipping is its own line. Massachusetts sales tax at 6.25% is estimated on merchandise plus shipping. Shopify calculates the final tax and shipping.";
    return note;
  }

  function renderCart(focusId) {
    var root = document.getElementById("cart-app");
    if (!root) return;
    var priced = MMC.priceCart(loadCart(), catalog, config.taxRate);
    if (priced.missing.length) saveCart(priced.lines.map(function (line) { return { id: line.product.id, qty: line.qty }; }));
    root.replaceChildren();
    if (!priced.lines.length) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      var heading = document.createElement("h2");
      heading.textContent = "Your cart is empty";
      var text = document.createElement("p");
      text.textContent = "Sample listings stay in this browser until you add them. No account is required.";
      var link = document.createElement("a");
      link.className = "button button-primary";
      link.href = document.body.getAttribute("data-shop-href") || "shop/index.html";
      link.textContent = "Browse the catalog";
      empty.append(heading, text, link);
      root.append(empty);
      return;
    }
    var layout = document.createElement("div");
    layout.className = "cart-layout";
    var list = document.createElement("div");
    priced.lines.forEach(function (line) { list.append(lineNode(line)); });
    var aside = document.createElement("aside");
    aside.className = "summary";
    var h = document.createElement("h2");
    h.textContent = "Order estimate";
    var checkout = document.createElement("a");
    checkout.className = "button button-primary";
    checkout.href = document.body.getAttribute("data-checkout-href") || "checkout/index.html";
    checkout.textContent = "Continue to checkout";
    aside.append(h, totalsNode(priced), shippingNote(priced), checkout);
    layout.append(list, aside);
    root.append(layout);
    appendCartCrossSell(root, priced.lines);
    if (focusId) {
      var focus = document.getElementById(focusId);
      if (focus) focus.focus();
    }
  }

  function fieldError(form, name, message) {
    var input = form.elements[name];
    var slot = document.getElementById("err-" + name);
    if (input) {
      input.setAttribute("aria-invalid", message ? "true" : "false");
      if (message) input.setAttribute("aria-describedby", "err-" + name);
    }
    if (slot) slot.textContent = message || "";
  }

  function validateCheckout(form) {
    var data = {
      firstName: form.firstName.value.trim(),
      lastName: form.lastName.value.trim(),
      email: form.email.value.trim(),
      phone: form.phone.value.trim(),
      address1: form.address1.value.trim(),
      address2: form.address2.value.trim(),
      city: form.city.value.trim(),
      zip: form.zip.value.trim(),
      note: form.note.value.trim()
    };
    var errors = {};
    if (!data.firstName) errors.firstName = "Enter a first name.";
    if (!data.lastName) errors.lastName = "Enter a last name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = "Enter an email address Shopify can use.";
    if (data.phone.replace(/\D/g, "").length < 10) errors.phone = "Enter a phone number, including the area code.";
    if (data.address1.length < 5) errors.address1 = "Enter a street address.";
    if (data.city.length < 2) errors.city = "Enter a city or town.";
    if (!MMC.isMaZip(data.zip)) errors.zip = "Enter a Massachusetts ZIP code. This estimate is for Massachusetts only.";
    if (!form.ackChoice.checked) errors.ackChoice = "Confirm that a larger mailbox is optional.";
    if (!form.ackShopify.checked) errors.ackShopify = "Confirm that payment happens on Shopify.";
    return { data: data, errors: errors };
  }

  function initCheckout() {
    var form = document.getElementById("checkout-form");
    if (!form) return;
    var priced = MMC.priceCart(loadCart(), catalog, config.taxRate);
    var empty = document.getElementById("checkout-empty");
    var summary = document.getElementById("checkout-summary");
    if (!priced.lines.length) {
      if (empty) empty.hidden = false;
      form.hidden = true;
      if (summary) summary.hidden = true;
      return;
    }
    form.hidden = false;
    if (summary) summary.hidden = false;
    if (summary) {
      var h = document.createElement("h2");
      h.textContent = "Order estimate";
      summary.append(h, totalsNode(priced), shippingNote(priced));
    }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var result = validateCheckout(form);
      Object.keys({ firstName: 1, lastName: 1, email: 1, phone: 1, address1: 1, city: 1, zip: 1, ackChoice: 1, ackShopify: 1 }).forEach(function (name) {
        fieldError(form, name, result.errors[name] || "");
      });
      var summaryBox = document.getElementById("error-summary");
      var names = Object.keys(result.errors);
      if (names.length) {
        if (summaryBox) {
          summaryBox.hidden = false;
          summaryBox.replaceChildren();
          var strong = document.createElement("strong");
          strong.textContent = "Check the form";
          var list = document.createElement("ul");
          names.forEach(function (name) {
            var li = document.createElement("li");
            var a = document.createElement("a");
            a.href = "#field-" + name;
            a.textContent = result.errors[name];
            li.append(a);
            list.append(li);
          });
          summaryBox.append(strong, list);
        }
        var first = form.elements[names[0]];
        if (first && first.focus) first.focus();
        return;
      }
      if (summaryBox) summaryBox.hidden = true;
      var current = MMC.priceCart(loadCart(), catalog, config.taxRate);
      var reference = "MMC-" + String(Math.floor(100000 + Math.random() * 900000));
      var status = MMC.shopifyStatus(
        { shopifyStoreDomain: config.shopifyStoreDomain },
        current.lines
      );
      var permalink = MMC.buildCartPermalink({
        domain: config.shopifyStoreDomain,
        lines: current.lines,
        customer: result.data,
        brandName: config.brandName,
        reference: reference,
        totals: current
      });
      var handoff = {
        reference: reference,
        createdAt: new Date().toISOString(),
        customer: result.data,
        lines: current.lines.map(function (line) {
          return {
            id: line.product.id,
            role: line.product.role,
            brand: line.product.brand,
            qty: line.qty,
            lineSubtotal: line.lineSubtotal,
            lineShipping: line.lineShipping
          };
        }),
        totals: {
          subtotal: current.subtotal,
          shipping: current.shipping,
          tax: current.tax,
          total: current.total,
          freight: current.freight
        },
        permalink: permalink,
        shopifyReady: status.ok,
        reasons: status.reasons
      };
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(handoff));
      localStorage.setItem(HANDOFF_KEY + ".latest", JSON.stringify(handoff));
      if (status.ok) {
        window.location.assign(permalink);
        return;
      }
      window.location.assign(document.body.getAttribute("data-handoff-href") || "complete/index.html");
    });
  }

  function appendMoney(parent, priced) {
    parent.append(totalsNode({
      subtotal: priced.subtotal,
      shipping: priced.shipping,
      tax: priced.tax,
      total: priced.total,
      freight: priced.freight
    }));
  }

  function initHandoff() {
    var root = document.getElementById("handoff-app");
    if (!root) return;
    var raw = sessionStorage.getItem(HANDOFF_KEY) || localStorage.getItem(HANDOFF_KEY + ".latest");
    var handoff = null;
    try { handoff = raw ? JSON.parse(raw) : null; } catch (error) { handoff = null; }
    if (!handoff || !handoff.reference) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      var h = document.createElement("h1");
      h.textContent = "No checkout in progress";
      var p = document.createElement("p");
      p.textContent = "Your browser does not have a saved handoff. Start from the cart.";
      var a = document.createElement("a");
      a.className = "button button-primary";
      a.href = document.body.getAttribute("data-cart-href") || "../../cart/index.html";
      a.textContent = "Back to cart";
      empty.append(h, p, a);
      root.append(empty);
      return;
    }
    var h1 = document.createElement("h1");
    h1.textContent = handoff.shopifyReady ? "Continuing to Shopify" : "Shopify checkout is not connected yet";
    var ref = document.createElement("p");
    ref.id = "handoff-reference";
    ref.textContent = "Catalog reference " + handoff.reference + ". This is not a Shopify order number, and no payment was taken on this website.";
    var status = document.createElement("div");
    status.className = handoff.shopifyReady ? "notice notice-pine" : "notice";
    status.id = "handoff-status";
    var statusText = document.createElement("p");
    statusText.textContent = handoff.shopifyReady
      ? "The store domain and variant IDs are set. Use the button if the browser did not open Shopify."
      : "Add shopify.storeDomain in site.config.mjs and a numeric shopifyVariantId on every product in the cart. Then rebuild. The permalink below is the handoff this page will use.";
    status.append(statusText);
    if (!handoff.shopifyReady && handoff.reasons) {
      var list = document.createElement("ul");
      handoff.reasons.forEach(function (reason) {
        var li = document.createElement("li");
        li.textContent = reason;
        list.append(li);
      });
      status.append(list);
    }
    var ship = document.createElement("div");
    ship.className = "panel";
    var shipH = document.createElement("h2");
    shipH.textContent = "Ship to";
    var shipP = document.createElement("p");
    var c = handoff.customer || {};
    shipP.textContent = [c.firstName, c.lastName].filter(Boolean).join(" ") + ", " +
      [c.address1, c.address2, c.city, "MA", c.zip].filter(Boolean).join(", ") + ". " +
      (c.email || "") + (c.phone ? " · " + c.phone : "");
    ship.append(shipH, shipP);
    var lines = document.createElement("div");
    lines.className = "panel";
    var linesH = document.createElement("h2");
    linesH.textContent = "Items";
    lines.append(linesH);
    (handoff.lines || []).forEach(function (line) {
      var row = document.createElement("p");
      row.textContent = line.qty + " × " + line.role + " · " + line.brand + " — " + MMC.formatMoney(line.lineSubtotal) + " plus shipping " + MMC.formatMoney(line.lineShipping);
      lines.append(row);
    });
    var money = document.createElement("aside");
    money.className = "summary";
    var moneyH = document.createElement("h2");
    moneyH.textContent = "Estimate handed to Shopify";
    money.append(moneyH);
    appendMoney(money, handoff.totals || {});
    var note = document.createElement("p");
    note.className = "muted";
    note.textContent = "Shipping stays on its own line. Tax is the Massachusetts 6.25% estimate on merchandise plus shipping. Shopify is the system of record once the store is connected. Address fields are included on the permalink; some Shopify checkouts ignore prefill and will ask again.";
    money.append(note);
    var label = document.createElement("label");
    label.htmlFor = "permalink";
    label.textContent = "Shopify cart permalink";
    var input = document.createElement("input");
    input.id = "permalink";
    input.readOnly = true;
    input.value = handoff.permalink || "";
    var actions = document.createElement("div");
    actions.className = "stack-actions";
    var copy = document.createElement("button");
    copy.type = "button";
    copy.className = "button button-secondary";
    copy.textContent = "Copy permalink";
    copy.addEventListener("click", function () {
      var done = function () { announce("Permalink copied."); copy.textContent = "Copied"; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(input.value).then(done).catch(function () { input.select(); });
      } else {
        input.select();
      }
    });
    var go = document.createElement("button");
    go.type = "button";
    go.className = "button button-primary";
    go.textContent = "Continue to Shopify checkout";
    go.disabled = !handoff.shopifyReady;
    if (handoff.shopifyReady) {
      go.addEventListener("click", function () { window.location.assign(handoff.permalink); });
    }
    actions.append(copy, go);
    root.append(h1, ref, status, ship, lines, money, label, input, actions);
  }

  function initInstaller() {
    var form = document.getElementById("installer-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (form.company && form.company.value) return;
      var errors = {};
      var name = form.name.value.trim();
      var email = form.email.value.trim();
      var town = form.town.value.trim();
      var phone = form.phone.value.trim();
      if (name.length < 2) errors.name = "Enter your name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter an email address.";
      if (town.length < 2) errors.town = "Enter your town.";
      if (!form.consent.checked) errors.consent = "Confirm we may contact you about this request.";
      ["name", "email", "town", "consent"].forEach(function (key) { fieldError(form, key, errors[key] || ""); });
      var box = document.getElementById("installer-errors");
      if (Object.keys(errors).length) {
        if (box) {
          box.hidden = false;
          box.textContent = "Please fix the highlighted fields.";
        }
        return;
      }
      if (box) box.hidden = true;
      var payload = {
        name: name,
        email: email,
        phone: phone,
        town: town,
        service: form.service.value,
        timing: form.timing.value.trim(),
        notes: form.notes.value.trim(),
        savedAt: new Date().toISOString()
      };
      var leads = [];
      try { leads = JSON.parse(localStorage.getItem(LEAD_KEY) || "[]"); } catch (error) { leads = []; }
      if (!Array.isArray(leads)) leads = [];
      leads.push(payload);
      localStorage.setItem(LEAD_KEY, JSON.stringify(leads));
      var endpoint = config.formEndpoint || "";
      var remote = false;
      try {
        var url = new URL(endpoint);
        remote = url.protocol === "https:" && url.hostname !== "example.com" && !url.hostname.endsWith(".example.com");
      } catch (error) {
        remote = false;
      }
      var finish = function (extra) {
        form.hidden = true;
        var success = document.getElementById("installer-success");
        if (success) {
          success.hidden = false;
          var extraNode = document.getElementById("installer-success-extra");
          if (extraNode) extraNode.textContent = extra;
        }
      };
      if (!remote) {
        finish("Saved in this browser only. No form service is connected yet. Set formEndpoint in site.config.mjs when you are ready to receive requests.");
        return;
      }
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      }).then(function (response) {
        if (!response.ok) throw new Error("Request failed");
        finish("Sent to the form endpoint configured for this site.");
      }).catch(function () {
        if (box) {
          box.hidden = false;
          box.textContent = "A copy is saved in this browser, but the form endpoint did not accept it.";
        }
      });
    });
  }

  function initBuyButton() {
    var slot = document.getElementById("shopify-buy-slot");
    if (!slot) return;
    var product = catalog.find(function (entry) { return entry.id === document.body.getAttribute("data-product-id"); });
    var token = config.shopifyStorefrontAccessToken || "";
    var domain = MMC.normalizeDomain(config.shopifyStoreDomain || "");
    if (!product || !token || !MMC.isDomain(domain) || !MMC.isVariantId(product.shopifyProductId)) return;
    slot.hidden = false;
    var script = document.createElement("script");
    script.src = "https://sdks.shopifycdn.com/buy-button/latest/buy-button-storefront.min.js";
    script.async = true;
    script.onload = function () {
      if (!window.ShopifyBuy || !window.ShopifyBuy.UI) return;
      var client = window.ShopifyBuy.buildClient({
        domain: domain,
        storefrontAccessToken: token
      });
      window.ShopifyBuy.UI.onReady(client).then(function (ui) {
        ui.createComponent("product", {
          id: product.shopifyProductId,
          node: slot,
          options: {
            product: {
              buttonDestination: "checkout",
              contents: { img: false, title: false, price: false }
            }
          }
        });
      });
    };
    document.body.appendChild(script);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (typeof MMC === "undefined") return;
    updateCount(loadCart());
    initNav();
    initAddButtons();
    var page = document.body.getAttribute("data-page");
    if (page === "shop") initShop();
    if (page === "cart") renderCart(null);
    if (page === "checkout") initCheckout();
    if (page === "handoff") initHandoff();
    if (page === "installer") initInstaller();
    if (page === "product") {
      initBuyButton();
      initProductCrossSell();
    }
  });

  var CROSS_SELL_IDS = [
    "sample-post-inground",
    "sample-post-spike",
    "sample-mount-kit",
    "sample-mount-plate",
    "sample-clamp-4x4",
    "sample-address-numbers",
    "sample-flag-hardware"
  ];

  function productPath(id) {
    var shop = document.body.getAttribute("data-shop-href") || "shop/index.html";
    var base = shop.replace(/shop\/index\.html$/, "");
    return base + "product/" + id + "/index.html";
  }

  function crossArt(product) {
    var link = document.createElement("a");
    link.className = "card-art";
    link.href = productPath(product.id);
    link.innerHTML = '<svg viewBox="0 0 640 480" aria-hidden="true" focusable="false"><rect width="640" height="480" fill="#f6f1e8"/><ellipse cx="320" cy="400" rx="190" ry="16" fill="#e5d9c8"/><rect x="230" y="150" width="180" height="150" rx="8" fill="' + (product.accent || "#1b3348") + '"/><rect x="250" y="300" width="28" height="90" fill="#5c4034"/></svg>';
    return link;
  }

  function crossCard(product) {
    var article = document.createElement("article");
    article.className = "product-card";
    var body = document.createElement("div");
    body.className = "card-body";
    var eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = product.brand;
    var title = document.createElement("h3");
    var titleLink = document.createElement("a");
    titleLink.href = productPath(product.id);
    titleLink.textContent = product.role;
    title.append(titleLink);
    var sample = document.createElement("p");
    sample.className = "sample-line";
    sample.textContent = "Sample price";
    var price = document.createElement("p");
    price.className = "price";
    price.textContent = MMC.formatMoney(product.priceCents);
    var button = document.createElement("button");
    button.type = "button";
    button.className = "button button-primary";
    button.setAttribute("data-add", product.id);
    button.textContent = "Add to cart";
    button.addEventListener("click", function () {
      addItem(product.id, 1);
      button.textContent = "Added";
      window.setTimeout(function () { button.textContent = "Add to cart"; }, 1200);
    });
    body.append(eyebrow, title, sample, price, button);
    article.append(crossArt(product), body);
    return article;
  }

  function crossSellNodes(skipIds) {
    return CROSS_SELL_IDS.filter(function (id) { return !skipIds[id]; }).map(function (id) {
      return catalog.find(function (entry) { return entry.id === id; });
    }).filter(Boolean);
  }

  function buildCrossSell(skipIds) {
    var picks = crossSellNodes(skipIds);
    if (!picks.length) return null;
    var section = document.createElement("section");
    section.className = "install-cross";
    var heading = document.createElement("h2");
    heading.textContent = "Add the post & hardware";
    var note = document.createElement("p");
    note.textContent = "Optional sample add-ons for the post, the mount, and the house number. A larger mailbox is not required by the Postal Service or by Massachusetts.";
    var grid = document.createElement("div");
    grid.className = "product-grid";
    picks.forEach(function (product) { grid.append(crossCard(product)); });
    var more = document.createElement("p");
    var moreLink = document.createElement("a");
    moreLink.className = "button button-secondary";
    moreLink.href = (document.body.getAttribute("data-shop-href") || "shop/index.html") + "?category=accessories";
    moreLink.textContent = "Shop accessories";
    more.append(moreLink);
    section.append(heading, note, grid, more);
    return section;
  }

  function initProductCrossSell() {
    var product = catalog.find(function (entry) { return entry.id === document.body.getAttribute("data-product-id"); });
    if (!product || product.category === "accessories" && product.art && String(product.art).indexOf("bundle") === 0) return;
    if (product.category === "accessories" && String(product.art || "").indexOf("bundle") === 0) return;
    var skip = {};
    skip[product.id] = true;
    if (String(product.art || "").indexOf("bundle") === 0) return;
    var section = buildCrossSell(skip);
    if (!section) return;
    var wrap = document.querySelector("main .wrap");
    if (!wrap) return;
    var headings = wrap.querySelectorAll("h2");
    var more = null;
    Array.prototype.forEach.call(headings, function (heading) {
      if (!more && heading.textContent.indexOf("More in") === 0) more = heading;
    });
    if (more) wrap.insertBefore(section, more);
    else wrap.append(section);
  }

  function appendCartCrossSell(root, lines) {
    var hasMailbox = lines.some(function (line) {
      return ["standard", "large", "locking", "decorative"].indexOf(line.product.category) !== -1;
    });
    if (!hasMailbox) return;
    var skip = {};
    lines.forEach(function (line) { skip[line.product.id] = true; });
    var section = buildCrossSell(skip);
    if (section) root.append(section);
  }
})();

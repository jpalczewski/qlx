
(function () {
  var qlx = window.qlx = window.qlx || {};

  // ---- helpers ----

  function qs(el, sel) { return el.querySelector(sel); }
  function qsa(el, sel) { return el.querySelectorAll(sel); }

  /** Safely remove all children from an element. */
  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function setResult(form, text) {
    var el = qs(form, "[data-print-result]");
    if (el) el.textContent = text;
  }

  // ---- label style (pair / single) ----

  var PAIR = "pair";
  var SINGLE = "single";
  var LAYOUT_KEY = "qlx.print.layout";
  var DESC_KEY = "qlx.print.description";
  var FIRST_ONLY_KEY = "qlx.print.pair_first_only";

  function storeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ }
  }

  /** Returns "pair" or "single" for a form; forms without the selector are single. */
  function currentLayout(form) {
    var sel = qs(form, "[data-print-layout]");
    if (!sel) return SINGLE;
    return sel.value === SINGLE ? SINGLE : PAIR;
  }

  /** True when the pair option "print only the first label (title)" is on. Pair style only. */
  function firstOnly(form) {
    if (currentLayout(form) !== PAIR) return false;
    var el = qs(form, "[data-pair-first-only]");
    return !!(el && el.checked);
  }

  /** Cut-every counts pairs in pair style (single labels when only the first label is printed): swap its label and its untouched default. */
  function syncCutEvery(form) {
    var pair = currentLayout(form) === PAIR && !firstOnly(form);
    var text = qs(form, "[data-cut-every-text]");
    if (text) {
      var label = text.getAttribute(pair ? "data-label-pair" : "data-label-single");
      if (label) text.textContent = label;
    }
    var input = qs(form, "[data-cut-every]");
    // A pair is one cut unit: unless the user chose a value, cut after every pair.
    if (input && !input._touched) input.value = currentLayout(form) === PAIR ? "1" : "0";
  }

  /** Show only the controls that apply to the selected label style. */
  function applyLayout(form) {
    var pair = currentLayout(form) === PAIR;
    var singleOnly = qsa(form, "[data-single-only]");
    for (var i = 0; i < singleOnly.length; i++) {
      singleOnly[i].style.display = pair ? "none" : "";
    }
    var descWrap = qs(form, "[data-description-wrap]");
    if (descWrap) descWrap.style.display = pair ? "" : "none";
    var firstWrap = qs(form, "[data-pair-first-only-wrap]");
    if (firstWrap) firstWrap.style.display = pair ? "" : "none";
    syncCutEvery(form);
  }

  function initLayout(form) {
    var sel = qs(form, "[data-print-layout]");
    if (!sel) return;
    var saved = storeGet(LAYOUT_KEY);
    if (saved === SINGLE || saved === PAIR) sel.value = saved;
    var desc = qs(form, "[data-print-description]");
    if (desc) desc.checked = storeGet(DESC_KEY) === "true";
    var first = qs(form, "[data-pair-first-only]");
    if (first) first.checked = storeGet(FIRST_ONLY_KEY) === "true";

    sel.addEventListener("change", function () {
      storeSet(LAYOUT_KEY, sel.value);
      applyLayout(form);
    });
    if (desc) {
      desc.addEventListener("change", function () {
        storeSet(DESC_KEY, desc.checked ? "true" : "false");
      });
    }
    if (first) {
      first.addEventListener("change", function () {
        storeSet(FIRST_ONLY_KEY, first.checked ? "true" : "false");
        syncCutEvery(form);
      });
    }
    var cut = qs(form, "[data-cut-every]");
    if (cut) {
      cut.addEventListener("input", function () { cut._touched = true; });
    }
    applyLayout(form);
  }

  /** Message for a warning code returned by print and preview, or "". */
  function warningText(code) {
    return code === "pair_fallback" ? qlx.t("labels.pair_fallback") : "";
  }

  function getFormValues(form) {
    var mode = form.getAttribute("data-print-mode");
    // Look for printer select: local first, then panel-level
    var printerSel = qs(form, "[data-print-printer]");
    if (!printerSel) {
      var panel = form.closest(".print-panel");
      if (panel) printerSel = qs(panel, "[data-panel-printer]");
    }
    var printerId = printerSel ? printerSel.value : "";
    var printerModel = "";
    if (printerSel && printerSel.selectedIndex >= 0) {
      printerModel = printerSel.options[printerSel.selectedIndex].getAttribute("data-model") || "";
    }

    var template = "";
    var templates = [];

    // Label style: "pair" (default, two labels per entity) or "single".
    // Forms without the selector (quick print) always print single labels.
    var layout = currentLayout(form);
    var descEl = qs(form, "[data-print-description]");
    var printDescription = (layout === PAIR && descEl) ? descEl.checked : false;

    if (layout === PAIR) {
      template = PAIR;
      templates = [PAIR];
    } else if (mode === "container-label") {
      var checked = qsa(form, 'input[name="print-schema"]:checked');
      for (var i = 0; i < checked.length; i++) {
        templates.push(checked[i].value);
      }
    } else {
      var tmplSel = qs(form, "[data-print-template]");
      if (tmplSel) template = tmplSel.value;
    }

    var dateEl = qs(form, "[data-print-date]");
    var printDate = dateEl ? dateEl.checked : false;

    var childrenEl = qs(form, "[data-print-children]");
    var showChildren = childrenEl ? childrenEl.checked : false;

    var textEl = qs(form, "[data-print-text]");
    var text = textEl ? textEl.value : "";

    var copiesEl = qs(form, "[data-copies]");
    var copies = copiesEl ? (parseInt(copiesEl.value, 10) || 1) : 1;

    var densityWrap = qs(form, "[data-density-wrap]");
    var densityEl = qs(form, "[data-density]");
    var density = (densityWrap && densityWrap.style.display !== "none" && densityEl)
        ? (parseInt(densityEl.value, 10) || 0)
        : 0;

    var cutEveryWrap = qs(form, "[data-cut-every-wrap]");
    var cutEveryEl = qs(form, "[data-cut-every]");
    var cutEvery = (cutEveryWrap && cutEveryWrap.style.display !== "none" && cutEveryEl)
        ? (parseInt(cutEveryEl.value, 10) || 0)
        : 0;

    var highResWrap = qs(form, "[data-high-res-wrap]");
    var highResEl = qs(form, "[data-high-res]");
    var highRes = (highResWrap && highResWrap.style.display !== "none" && highResEl)
        ? highResEl.checked
        : false;

    return {
      mode: mode,
      printerId: printerId,
      printerModel: printerModel,
      template: template,
      templates: templates,
      layout: layout,
      pairPages: firstOnly(form) ? "first" : "both",
      printDescription: printDescription,
      printDate: printDate,
      showChildren: showChildren,
      text: text,
      endpoint: form.getAttribute("data-endpoint"),
      entityId: form.getAttribute("data-entity-id"),
      copies: copies,
      density: density,
      cutEvery: cutEvery,
      highRes: highRes
    };
  }

  function buildPrintBody(vals) {
    if (vals.mode === "container-label") {
      return JSON.stringify({
        printer_id: vals.printerId,
        templates: vals.templates,
        print_date: vals.printDate,
        print_description: vals.printDescription,
        pair_pages: vals.pairPages,
        show_children: vals.showChildren,
        copies: vals.copies,
        density: vals.density,
        cut_every: vals.cutEvery,
        high_res: vals.highRes
      });
    }
    if (vals.mode === "adhoc") {
      return JSON.stringify({
        text: vals.text,
        printer_id: vals.printerId,
        template: vals.template,
        print_date: vals.printDate,
        copies: vals.copies,
        density: vals.density,
        cut_every: vals.cutEvery,
        high_res: vals.highRes
      });
    }
    // item or bulk-items
    return JSON.stringify({
      printer_id: vals.printerId,
      template: vals.template,
      print_date: vals.printDate,
      print_description: vals.printDescription,
      pair_pages: vals.pairPages,
      copies: vals.copies,
      density: vals.density,
      cut_every: vals.cutEvery,
      high_res: vals.highRes
    });
  }

  // ---- client-side rendering for designer templates ----

  /** Build a Fabric.js canvas from a designer template response. Returns {canvas, fabricCanvas, cleanup}. */
  function buildDesignerCanvas(response, canvasEl) {
    var elements = [];
    try { elements = JSON.parse(response.template.elements || "[]"); } catch (e) { /* empty */ }
    var itemData = response.item_data || {};

    var params = {
      name: itemData.Name || "",
      description: itemData.Description || "",
      location: itemData.Location || "",
      id: itemData.BarcodeID || "",
      qr_url: itemData.QRContent || "",
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toTimeString().slice(0, 5),
      printer: ""
    };

    var t = response.template;
    var w = t.width_mm > 0 ? Math.round(t.width_mm * 203 / 25.4) : (t.width_px || 384);
    var h = t.height_mm > 0 ? Math.round(t.height_mm * 203 / 25.4) : (t.height_px || 240);

    canvasEl.width = w;
    canvasEl.height = h;

    var fc = new fabric.StaticCanvas(canvasEl, { width: w, height: h, backgroundColor: "#ffffff" });
    var promise = window.QlxFormat.qlxToCanvas(fc, elements, params).then(function () {
      fc.renderAll();
      return fc;
    });

    return { fabricCanvas: fc, promise: promise };
  }

  function renderDesigner(response, printerId, resultEl) {
    var tmpCanvas = document.createElement("canvas");
    tmpCanvas.style.display = "none";
    document.body.appendChild(tmpCanvas);

    var ctx = buildDesignerCanvas(response, tmpCanvas);
    return ctx.promise.then(function (fc) {
      return window.LabelPrint.print(fc, printerId, 2);
    }).then(function () {
      if (resultEl) resultEl.textContent = qlx.t("inventory.printed");
    }).catch(function (e) {
      if (resultEl) resultEl.textContent = qlx.t("error.status") + ": " + e;
    }).finally(function () {
      ctx.fabricCanvas.dispose();
      if (tmpCanvas.parentNode) tmpCanvas.parentNode.removeChild(tmpCanvas);
    });
  }

  // ---- preview ----

  function getPreviewDialog() {
    return document.querySelector("[data-preview-dialog]");
  }

  function showPreview(form) {
    var vals = getFormValues(form);
    var dialog = getPreviewDialog();
    if (!dialog) return;

    var titleEl = qs(dialog, "[data-preview-title]");
    var contentEl = qs(dialog, "[data-preview-content]");
    var loadingEl = qs(dialog, "[data-preview-loading]");
    var ditherCheckbox = qs(dialog, "[data-preview-dither]");

    // Set i18n labels each time dialog opens (translations may not be loaded at init time)
    if (titleEl) titleEl.textContent = qlx.t("labels.preview_title");
    var ditherLabel = qs(dialog, "[data-preview-dither-label]");
    if (ditherLabel) ditherLabel.textContent = qlx.t("labels.show_dithering");
    var cancelLabel = qs(dialog, "[data-preview-cancel-label]");
    if (cancelLabel) cancelLabel.textContent = qlx.t("action.cancel");
    var printLabel = qs(dialog, "[data-preview-print-label]");
    if (printLabel) printLabel.textContent = qlx.t("action.print");

    clearChildren(contentEl);
    if (loadingEl) {
      var spinner = loadingEl.cloneNode(true);
      spinner.style.display = "";
      contentEl.appendChild(spinner);
    }

    if (ditherCheckbox) ditherCheckbox.checked = false;

    // Store form reference for print action
    dialog._printForm = form;
    dialog._previewState = null;

    dialog.showModal();

    if (vals.mode === "adhoc" && !vals.text.trim()) {
      clearChildren(contentEl);
      var p = document.createElement("p");
      p.textContent = qlx.t("inventory.enter_text");
      contentEl.appendChild(p);
      return;
    }

    if (vals.mode === "container-label") {
      if (vals.templates.length === 0) {
        clearChildren(contentEl);
        var msg = document.createElement("p");
        msg.textContent = qlx.t("inventory.select_template");
        contentEl.appendChild(msg);
        return;
      }
      loadServerPreview(vals, contentEl, dialog);
    } else if (vals.mode === "bulk-items") {
      clearChildren(contentEl);
      var note = document.createElement("p");
      note.className = "preview-note";
      note.textContent = qlx.t("labels.preview_bulk_note");
      contentEl.appendChild(note);
    } else {
      loadServerPreview(vals, contentEl, dialog);
    }
  }

  function loadServerPreview(vals, contentEl, dialog) {
    var previewUrl;

    if (vals.mode === "adhoc") {
      previewUrl = "/adhoc/preview?template=" + encodeURIComponent(vals.template) +
        "&text=" + encodeURIComponent(vals.text) +
        "&print_date=" + vals.printDate;
    } else if (vals.mode === "container-label") {
      previewUrl = "/containers/" + vals.entityId + "/preview?template=" +
        encodeURIComponent(vals.templates[0]) +
        "&print_date=" + vals.printDate +
        "&show_children=" + vals.showChildren;
    } else {
      // item
      previewUrl = "/items/" + vals.entityId + "/preview?template=" +
        encodeURIComponent(vals.template) +
        "&print_date=" + vals.printDate;
    }

    if (vals.printerId) {
      previewUrl += "&printer_id=" + encodeURIComponent(vals.printerId);
    }
    if (vals.layout === PAIR && vals.mode !== "adhoc") {
      // Both labels of the pair stacked in one image, or only the first one.
      previewUrl += "&page=" + (vals.pairPages === "first" ? "1" : "all") +
        "&print_description=" + vals.printDescription;
    }

    fetch(previewUrl, {
      headers: { "Accept": "application/json, image/png" }
    }).then(function (resp) {
      var ct = resp.headers.get("Content-Type") || "";
      if (ct.indexOf("image/png") >= 0) {
        var warning = resp.headers.get("X-Qlx-Warning") || "";
        return resp.blob().then(function (blob) {
          return { type: "image", blob: blob, warning: warning };
        });
      }
      return resp.json().then(function (data) {
        return { type: "json", data: data };
      });
    }).then(function (result) {
      clearChildren(contentEl);

      if (result.type === "image") {
        // Server-rendered PNG (built-in schema)
        var url = URL.createObjectURL(result.blob);
        var img = document.createElement("img");
        img.src = url;
        img.className = "preview-image";
        img.alt = qlx.t("labels.preview_title");
        if (vals.layout === PAIR && vals.pairPages !== "first" && !result.warning) {
          img.setAttribute("data-preview-pair", "");
        }
        contentEl.appendChild(img);
        if (result.warning) {
          var warn = document.createElement("p");
          warn.className = "preview-note";
          warn.setAttribute("data-preview-warning", result.warning);
          warn.textContent = warningText(result.warning);
          contentEl.appendChild(warn);
        }

        dialog._previewState = { type: "image", img: img, originalUrl: url };
      } else if (result.data && result.data.render === "client") {
        // Designer template: render in Fabric.js canvas
        renderDesignerPreview(result.data, contentEl, dialog);
      } else if (result.data && result.data.error) {
        var errP = document.createElement("p");
        errP.textContent = result.data.error;
        contentEl.appendChild(errP);
      }
    }).catch(function (e) {
      clearChildren(contentEl);
      var errP = document.createElement("p");
      errP.textContent = qlx.t("error.status") + ": " + e;
      contentEl.appendChild(errP);
    });
  }

  function renderDesignerPreview(response, contentEl, dialog) {
    var canvasEl = document.createElement("canvas");
    canvasEl.className = "preview-canvas";
    contentEl.appendChild(canvasEl);

    var ctx = buildDesignerCanvas(response, canvasEl);
    ctx.promise.then(function () {
      dialog._previewState = {
        type: "canvas",
        canvas: canvasEl,
        fabricCanvas: ctx.fabricCanvas,
        response: response
      };
    });
  }

  function applyDither(dialog, enabled) {
    var state = dialog._previewState;
    if (!state) return;

    var contentEl = qs(dialog, "[data-preview-content]");

    if (state.type === "image") {
      if (enabled) {
        var img = state.img;
        var tmpCanvas = document.createElement("canvas");
        tmpCanvas.width = img.naturalWidth;
        tmpCanvas.height = img.naturalHeight;
        var ctx = tmpCanvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        var dithered = window.LabelDither.dither(tmpCanvas);
        img.src = dithered.toDataURL("image/png");
      } else {
        state.img.src = state.originalUrl;
      }
    } else if (state.type === "canvas") {
      if (enabled) {
        var dataUrl = state.fabricCanvas.toDataURL({ format: "png", multiplier: 2 });
        var tmpImg = new Image();
        tmpImg.onload = function () {
          var tmpC = document.createElement("canvas");
          tmpC.width = tmpImg.width;
          tmpC.height = tmpImg.height;
          var tmpCtx = tmpC.getContext("2d");
          tmpCtx.drawImage(tmpImg, 0, 0);
          var ditherResult = window.LabelDither.dither(tmpC);

          state.canvas.style.display = "none";
          var ditherImg = qs(contentEl, ".preview-dithered");
          if (!ditherImg) {
            ditherImg = document.createElement("img");
            ditherImg.className = "preview-dithered preview-image";
            contentEl.appendChild(ditherImg);
          }
          ditherImg.src = ditherResult.toDataURL("image/png");
          ditherImg.style.display = "";
        };
        tmpImg.src = dataUrl;
      } else {
        state.canvas.style.display = "";
        var existing = qs(contentEl, ".preview-dithered");
        if (existing) existing.style.display = "none";
      }
    }
  }

  // ---- direct print (no preview) ----

  function doPrint(form) {
    var vals = getFormValues(form);

    if (vals.mode === "adhoc" && !vals.text.trim()) {
      setResult(form, qlx.t("inventory.enter_text"));
      return;
    }

    if (vals.mode === "container-label" && vals.templates.length === 0) {
      setResult(form, qlx.t("inventory.select_template"));
      return;
    }

    if (vals.mode === "bulk-items") {
      doBulkPrint(form, vals);
      return;
    }

    setResult(form, "...");

    var body = buildPrintBody(vals);

    fetch(vals.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: body
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) {
        setResult(form, qlx.t("error.status") + ": " + (d.error || "unknown"));
        return;
      }
      if (d.render === "client") {
        setResult(form, qlx.t("labels.rendering"));
        renderDesigner(d, vals.printerId, qs(form, "[data-print-result]"));
        return;
      }
      var text = qlx.t("inventory.printed");
      if (d.warning) text += " " + warningText(d.warning);
      setResult(form, text);
    }).catch(function (e) {
      setResult(form, qlx.t("error.status") + ": " + e);
    });
  }

  // ---- bulk print ----

  function doBulkPrint(form, vals) {
    setResult(form, qlx.t("labels.fetching_items"));

    fetch("/containers/" + vals.entityId + "/items-json", {
      headers: { "Accept": "application/json" }
    }).then(function (r) { return r.json(); }).then(function (items) {
      if (!items || items.length === 0) {
        setResult(form, qlx.t("labels.no_items_to_print"));
        return;
      }

      setResult(form, qlx.t("labels.printing_count").replace("{count}", items.length));

      var printed = 0;
      var errors = [];
      var warning = "";
      var bulkBody = buildPrintBody(vals);

      function printNext(i) {
        if (i >= items.length) {
          var text;
          if (errors.length > 0) {
            text = qlx.t("labels.printed_with_errors")
              .replace("{printed}", printed)
              .replace("{total}", items.length)
              .replace("{errors}", errors.join(", "));
          } else {
            text = qlx.t("labels.printed_count").replace("{count}", printed);
          }
          if (warning) text += " " + warningText(warning);
          setResult(form, text);
          return;
        }

        fetch("/items/" + items[i].id + "/print", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: bulkBody
        }).then(function (r) { return r.json(); }).then(function (d) {
          if (d.warning) warning = d.warning;
          if (d.ok && d.render !== "client") {
            printed++;
          } else if (d.ok && d.render === "client") {
            return renderDesigner(d, vals.printerId, null).then(function () {
              printed++;
            });
          } else {
            errors.push(items[i].name + ": " + (d.error || "failed"));
          }
        }).catch(function (e) {
          errors.push(items[i].name + ": " + e);
        }).finally(function () {
          printNext(i + 1);
        });
      }

      printNext(0);
    }).catch(function (e) {
      setResult(form, qlx.t("error.status") + ": " + e);
    });
  }

  // ---- print from preview dialog ----

  function printFromPreview(dialog) {
    var form = dialog._printForm;
    if (!form) return;

    dialog.close();
    doPrint(form);
  }

  // ---- template filtering ----

  /** Core filter: hide template options that don't match the selected printer model. */
  function applyTemplateFilter(printerSel, templateSel) {
    if (!printerSel || !templateSel) return;

    var selected = printerSel.options[printerSel.selectedIndex];
    var model = selected ? selected.getAttribute("data-model") : "";

    var firstVisible = null;
    var currentHidden = false;

    Array.from(templateSel.options).forEach(function (opt) {
      var target = opt.getAttribute("data-target");
      if (!target || target === "universal" || target === "printer:" + model) {
        opt.hidden = false;
        opt.disabled = false;
        if (!firstVisible) firstVisible = opt;
      } else {
        opt.hidden = true;
        opt.disabled = true;
        if (opt.selected) currentHidden = true;
      }
    });

    if (currentHidden && firstVisible) {
      firstVisible.selected = true;
    }
  }

  function filterTemplates(form) {
    applyTemplateFilter(qs(form, "[data-print-printer]"), qs(form, "[data-print-template]"));
  }

  // ---- capabilities & print options ----

  /** Fetch printer capabilities. Returns a Promise resolving to the caps object or null on error. */
  function fetchCapabilities(printerId) {
    return fetch("/printers/" + encodeURIComponent(printerId) + "/capabilities", {
      headers: { "Accept": "application/json" }
    }).then(function (resp) {
      if (!resp.ok) { console.warn('fetchCapabilities: non-OK response', resp.status, printerId); return null; }
      return resp.json();
    }).catch(function (e) {
      console.warn("fetchCapabilities failed:", e);
      return null;
    });
  }

  /** Show or hide a wrapper div. */
  function setVisible(el, visible) {
    if (!el) return;
    el.style.display = visible ? "" : "none";
  }

  /** Apply capabilities to show/hide optional print option controls in form. */
  function applyCapabilities(form, caps) {
    var densityWrap = qs(form, "[data-density-wrap]");
    var cutEveryWrap = qs(form, "[data-cut-every-wrap]");
    var highResWrap = qs(form, "[data-high-res-wrap]");

    if (!caps) {
      setVisible(densityWrap, false);
      setVisible(cutEveryWrap, false);
      setVisible(highResWrap, false);
      return;
    }

    // Density: show if range is nonzero (max > min)
    var densityRange = caps.density_range || [0, 0];
    var showDensity = densityRange[1] > densityRange[0];
    setVisible(densityWrap, showDensity);
    if (showDensity) {
      var densityEl = qs(form, "[data-density]");
      if (densityEl) {
        densityEl.min = densityRange[0];
        densityEl.max = densityRange[1];
        densityEl.value = caps.density_default || densityRange[0];
        var valueEl = qs(form, "[data-density-value]");
        if (valueEl) valueEl.textContent = densityEl.value;
      }
    }

    // Cut every: show if cut_supported
    setVisible(cutEveryWrap, !!caps.cut_supported);
    syncCutEvery(form);

    // High res: show if high_res_supported
    setVisible(highResWrap, !!caps.high_res_supported);
  }

  /** Wire density slider to update its value display. */
  function initDensityDisplay(form) {
    var densityEl = qs(form, "[data-density]");
    var valueEl = qs(form, "[data-density-value]");
    if (densityEl && valueEl) {
      densityEl.addEventListener("input", function () {
        valueEl.textContent = densityEl.value;
      });
    }
  }

  /** Called when printer selection changes. Fetches capabilities and applies them. */
  function onPrinterChange(form, printerId) {
    if (!printerId) {
      applyCapabilities(form, null);
      return;
    }
    fetchCapabilities(printerId).then(function (caps) {
      applyCapabilities(form, caps);
    });
  }

  // ---- initialization ----

  function initForm(form) {
    if (form._printFormInit) return;
    form._printFormInit = true;

    initDensityDisplay(form);
    initLayout(form);

    var printerSel = qs(form, "[data-print-printer]");
    if (printerSel) {
      printerSel.addEventListener("change", function () {
        filterTemplates(form);
        onPrinterChange(form, printerSel.value);
      });
      filterTemplates(form);
      if (printerSel.value) {
        onPrinterChange(form, printerSel.value);
      }
    }

    var printBtn = qs(form, "[data-print-btn]");
    if (printBtn) {
      printBtn.addEventListener("click", function () {
        doPrint(form);
      });
    }

    var previewBtn = qs(form, "[data-print-preview]");
    if (previewBtn) {
      previewBtn.addEventListener("click", function () {
        showPreview(form);
      });
    }
  }

  function initDialog() {
    var dialog = getPreviewDialog();
    if (!dialog || dialog._initialized) return;
    dialog._initialized = true;

    var closeBtns = qsa(dialog, "[data-preview-close]");
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].addEventListener("click", function () {
        dialog.close();
      });
    }

    var ditherCheckbox = qs(dialog, "[data-preview-dither]");
    if (ditherCheckbox) {
      ditherCheckbox.addEventListener("change", function () {
        applyDither(dialog, ditherCheckbox.checked);
      });
    }

    var printBtn = qs(dialog, "[data-preview-print]");
    if (printBtn) {
      printBtn.addEventListener("click", function () {
        printFromPreview(dialog);
      });
    }

    // Close on backdrop click
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });
  }

  function initPanel(panel) {
    if (panel._panelInit) return;
    panel._panelInit = true;

    // Tab switching
    var tabs = qsa(panel, ".print-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener("click", function () {
        var tabName = this.getAttribute("data-tab");
        var allTabs = qsa(panel, ".print-tab");
        var allContents = qsa(panel, ".print-tab-content");
        for (var j = 0; j < allTabs.length; j++) {
          allTabs[j].classList.toggle("active", allTabs[j].getAttribute("data-tab") === tabName);
        }
        for (var k = 0; k < allContents.length; k++) {
          allContents[k].classList.toggle("active", allContents[k].getAttribute("data-tab-content") === tabName);
        }
      });
    }

    // Panel printer → filter templates in child forms
    var panelPrinter = qs(panel, "[data-panel-printer]");
    if (panelPrinter) {
      panelPrinter.addEventListener("change", function () {
        var forms = qsa(panel, "[data-print-form]");
        for (var f = 0; f < forms.length; f++) {
          filterTemplatesInPanel(forms[f], panelPrinter);
          onPrinterChange(forms[f], panelPrinter.value);
        }
      });
      // Initial filter
      var forms = qsa(panel, "[data-print-form]");
      for (var f = 0; f < forms.length; f++) {
        filterTemplatesInPanel(forms[f], panelPrinter);
        if (panelPrinter.value) {
          onPrinterChange(forms[f], panelPrinter.value);
        }
      }
    }
  }

  function filterTemplatesInPanel(form, printerSel) {
    applyTemplateFilter(printerSel, qs(form, "[data-print-template]"));
  }

  function initAll(root) {
    root = root || document;
    var forms = qsa(root, "[data-print-form]");
    for (var i = 0; i < forms.length; i++) {
      initForm(forms[i]);
    }
    var panels = qsa(root, ".print-panel");
    for (var p = 0; p < panels.length; p++) {
      initPanel(panels[p]);
    }
    initDialog();
  }

  // Auto-init on page load
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { initAll(); });
  } else {
    initAll();
  }

  // Re-init after HTMX swaps
  document.body.addEventListener("htmx:afterSwap", function (e) {
    initAll(e.detail.target);
  });

  // Backward compatibility: ID-based template filtering used by legacy code
  qlx.filterTemplates = function (printerSelectId, templateSelectId) {
    applyTemplateFilter(
      document.getElementById(printerSelectId),
      document.getElementById(templateSelectId)
    );
  };
  window.filterTemplates = qlx.filterTemplates;

  // Public API
  qlx.PrintForm = {
    init: initAll,
    print: doPrint,
    preview: showPreview,
    filterTemplates: filterTemplates
  };
})();

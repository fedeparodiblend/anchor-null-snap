// Null Snap
// One-click null creation panel for After Effects (9-point grid).
//
// Copyright (C) 2026 Fede Parodi
// https://github.com/fedeparodiblend/anchor-null-snap
//
// SPDX-License-Identifier: GPL-3.0-or-later
// This is free software: you can redistribute it and/or modify it under the
// terms of the GNU General Public License, version 3 or later
// (https://www.gnu.org/licenses/gpl-3.0.html). It's free and provided as is,
// without warranty of any kind.
//
// Null Snap never connects to the internet unless you check for updates.
(function buildNullSnap(thisObj) {
    var scriptversion = "1.0.2";

    // -------------------------------------------------------------------
    // Environment / platform helpers
    // -------------------------------------------------------------------
    var isMac = ($.os.indexOf("Mac") !== -1);
    var modCtrl = isMac ? "Cmd" : "Ctrl";
    var modAlt = isMac ? "Option" : "Alt";

    // -------------------------------------------------------------------
    // Panel / window bootstrap: docked when opened from the Window menu,
    // otherwise a floating palette.
    // -------------------------------------------------------------------
    var isPanel = (thisObj instanceof Panel);
    var win = isPanel ? thisObj : new Window("palette", "Null Snap", undefined, {resizeable: true});
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 0;
    win.margins = 0;
    win.minimumSize = isPanel ? [40, 40] : [180, 40];

    // -------------------------------------------------------------------
    // Color conversion helpers (used by the accent-color preference)
    // -------------------------------------------------------------------
    function hexToRgb(hex) {
        hex = hex.replace(/^#/, "");
        if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        if (hex.length !== 6) return null;
        var r = parseInt(hex.substring(0, 2), 16) / 255;
        var g = parseInt(hex.substring(2, 4), 16) / 255;
        var b = parseInt(hex.substring(4, 6), 16) / 255;
        if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
        return [r, g, b, 1];
    }

    function rgbToHex(rgb) {
        var r = Math.round(rgb[0] * 255).toString(16);
        var g = Math.round(rgb[1] * 255).toString(16);
        var b = Math.round(rgb[2] * 255).toString(16);
        return "#" + (r.length === 1 ? "0" + r : r) +
                     (g.length === 1 ? "0" + g : g) +
                     (b.length === 1 ? "0" + b : b);
    }

    // After Effects' default label colors as [r, g, b, a], indexed by label number.
    var AE_LABEL_COLORS = [
        [0.5, 0.5, 0.5, 1],    // 0: None (50% gray)
        [0.71, 0.22, 0.22, 1], // 1: Red
        [0.89, 0.86, 0.21, 1], // 2: Yellow
        [0.39, 0.77, 0.69, 1], // 3: Aqua
        [0.89, 0.58, 0.63, 1], // 4: Pink
        [0.69, 0.54, 0.78, 1], // 5: Lavender
        [0.89, 0.68, 0.53, 1], // 6: Peach
        [0.77, 0.85, 0.65, 1], // 7: Sea Foam
        [0.46, 0.59, 0.84, 1], // 8: Blue
        [0.58, 0.78, 0.44, 1], // 9: Green
        [0.55, 0.38, 0.69, 1], // 10: Purple
        [0.89, 0.54, 0.24, 1], // 11: Orange
        [0.58, 0.42, 0.25, 1], // 12: Brown
        [0.78, 0.35, 0.55, 1], // 13: Fuchsia
        [0.25, 0.69, 0.80, 1], // 14: Cyan
        [0.65, 0.56, 0.46, 1], // 15: Sandstone
        [0.33, 0.58, 0.33, 1]  // 16: Dark Green
    ];

    // -------------------------------------------------------------------
    // Persisted preferences
    // -------------------------------------------------------------------
    var PREF_SECTION = "NullSnap_Settings";
    var DEFAULT_SIZE = 24;
    var DEFAULT_COLOR = [0.176, 0.549, 0.922, 1];
    var DEFAULT_NULL_ORIGIN = 0;
    var DEFAULT_NULL_VIS = 0;
    var DEFAULT_PRESERVE_HIERARCHY = true;
    var DEFAULT_DETECT_SHARED = true;
    var DEFAULT_GRID_ALIGN = 1;
    var DEFAULT_LABEL_COLOR = 2;
    var DEFAULT_INHERIT_LABEL = true;
    var DEFAULT_DEPTH_POS = 1;
    var DEFAULT_IGNORE_EFFECTS = true;

    var currentIconSize = DEFAULT_SIZE;
    var currentAccentColor = DEFAULT_COLOR.slice();
    var currentNullOrigin = DEFAULT_NULL_ORIGIN;
    var currentNullVisibility = DEFAULT_NULL_VIS;
    var currentPreserveHierarchy = DEFAULT_PRESERVE_HIERARCHY;
    var currentDetectShared = DEFAULT_DETECT_SHARED;
    var currentGridAlign = DEFAULT_GRID_ALIGN;
    var currentLabelColor = DEFAULT_LABEL_COLOR;
    var currentInheritLabel = DEFAULT_INHERIT_LABEL;
    var currentDepthPos = DEFAULT_DEPTH_POS;
    var currentIgnoreEffects = DEFAULT_IGNORE_EFFECTS;
    var gridBtns = [];

    if (app.settings.haveSetting(PREF_SECTION, "GridSize")) {
        var savedSize = parseFloat(app.settings.getSetting(PREF_SECTION, "GridSize"));
        if (!isNaN(savedSize)) currentIconSize = savedSize;
    }
    if (app.settings.haveSetting(PREF_SECTION, "AccentColor")) {
        var savedHex = app.settings.getSetting(PREF_SECTION, "AccentColor");
        var parsedColor = hexToRgb(savedHex);
        if (parsedColor) currentAccentColor = parsedColor;
    }
    if (app.settings.haveSetting(PREF_SECTION, "NullOrigin")) {
        var savedOrigin = parseInt(app.settings.getSetting(PREF_SECTION, "NullOrigin"));
        if (!isNaN(savedOrigin)) currentNullOrigin = savedOrigin;
    }
    if (app.settings.haveSetting(PREF_SECTION, "NullVisibility")) {
        var savedVis = parseInt(app.settings.getSetting(PREF_SECTION, "NullVisibility"));
        if (!isNaN(savedVis)) currentNullVisibility = savedVis;
    }
    if (app.settings.haveSetting(PREF_SECTION, "PreserveHierarchy")) {
        currentPreserveHierarchy = app.settings.getSetting(PREF_SECTION, "PreserveHierarchy") === "true";
    }
    if (app.settings.haveSetting(PREF_SECTION, "DetectSharedParent")) {
        currentDetectShared = app.settings.getSetting(PREF_SECTION, "DetectSharedParent") === "true";
    }
    if (app.settings.haveSetting(PREF_SECTION, "GridAlignment")) {
        var savedAlign = parseInt(app.settings.getSetting(PREF_SECTION, "GridAlignment"));
        if (!isNaN(savedAlign)) currentGridAlign = savedAlign;
    }
    if (app.settings.haveSetting(PREF_SECTION, "LabelColor")) {
        var savedLabel = parseInt(app.settings.getSetting(PREF_SECTION, "LabelColor"));
        if (!isNaN(savedLabel)) currentLabelColor = savedLabel;
    }
    if (app.settings.haveSetting(PREF_SECTION, "InheritLabel")) {
        currentInheritLabel = app.settings.getSetting(PREF_SECTION, "InheritLabel") === "true";
    }
    if (app.settings.haveSetting(PREF_SECTION, "DepthPosition")) {
        var savedDepth = parseInt(app.settings.getSetting(PREF_SECTION, "DepthPosition"));
        if (!isNaN(savedDepth)) currentDepthPos = savedDepth;
    }
    if (app.settings.haveSetting(PREF_SECTION, "TrueAlphaIgnoreEffects")) {
        currentIgnoreEffects = app.settings.getSetting(PREF_SECTION, "TrueAlphaIgnoreEffects") === "true";
    }

    function savePreferences() {
        app.settings.saveSetting(PREF_SECTION, "GridSize", currentIconSize.toString());
        app.settings.saveSetting(PREF_SECTION, "AccentColor", rgbToHex(currentAccentColor));
        app.settings.saveSetting(PREF_SECTION, "NullOrigin", currentNullOrigin.toString());
        app.settings.saveSetting(PREF_SECTION, "NullVisibility", currentNullVisibility.toString());
        app.settings.saveSetting(PREF_SECTION, "PreserveHierarchy", currentPreserveHierarchy.toString());
        app.settings.saveSetting(PREF_SECTION, "DetectSharedParent", currentDetectShared.toString());
        app.settings.saveSetting(PREF_SECTION, "GridAlignment", currentGridAlign.toString());
        app.settings.saveSetting(PREF_SECTION, "LabelColor", currentLabelColor.toString());
        app.settings.saveSetting(PREF_SECTION, "InheritLabel", currentInheritLabel.toString());
        app.settings.saveSetting(PREF_SECTION, "DepthPosition", currentDepthPos.toString());
        app.settings.saveSetting(PREF_SECTION, "TrueAlphaIgnoreEffects", currentIgnoreEffects.toString());
    }

    // -------------------------------------------------------------------
    // Options of the null's "Anchor Point" dropdown and default size
    // -------------------------------------------------------------------
    var ANCHOR_LABELS = [
        "Top Left", "Top Center", "Top Right",
        "Mid Left", "Center", "Mid Right",
        "Bottom Left", "Bottom Center", "Bottom Right"
    ];
    // 1-based position of each anchor id in ANCHOR_LABELS, used as dropdown value.
    var ANCHOR_INDEX = {
        topLeft: 1, topCenter: 2, topRight: 3,
        midLeft: 4, center: 5, midRight: 6,
        bottomLeft: 7, bottomCenter: 8, bottomRight: 9
    };
    var DEFAULT_NULL_SIZE = 100;

    // -------------------------------------------------------------------
    // Bounding box calculation
    // -------------------------------------------------------------------
    // useAlphaBounds = false: fast path via sourceRectAtTime (geometric bounds).
    // useAlphaBounds = true: measures the rendered alpha channel with
    // sampleImage(), so masks and transparent areas are taken into account.
    // Effects are included unless the "Ignore effects" preference is on, in
    // which case the layer is measured on a temporary duplicate with its
    // effects turned off. The measurement runs inside an expression on a
    // disabled helper shape layer and the result is read back as path vertices.
    //
    // sampleImage() facts this relies on:
    // - It returns the exact average of the sampled area, at any radius, but
    //   only at 32 bpc. At 8/16 bpc the average is quantized, so thin or
    //   sparse content inside a large area reads as empty. getSelectionBounds
    //   switches the project to 32 bpc while measuring.
    // - Normal AV layers are sampled in layer coordinates. Shape, text and
    //   continuously rasterized / collapsed layers are sampled in comp
    //   coordinates.
    // - For 3D or rotated comp-space layers the sampled buffer cannot be
    //   mapped back to layer space reliably, so those are measured on a
    //   temporary flattened duplicate.
    var ALPHA_COVERAGE_EPS = 0.001;  // Minimum alpha coverage (in sampled pixels) for a region to count as visible.
    var ALPHA_TOLERANCE = 0.1;       // Edge precision, in sampled pixels.
    var ALPHA_SEARCH_RADIUS = 20000; // How far around sourceRect content is searched for, in sampled pixels.

    // Applies an expression to the helper path and returns its vertices.
    // Toggling expressionEnabled forces a re-evaluation; the random trailing
    // comment defeats AE's expression cache.
    function evaluateHelperPath(helperShapeProp, expr, time) {
        helperShapeProp.expressionEnabled = false;
        helperShapeProp.expression = expr + "\n// " + Math.random();
        helperShapeProp.expressionEnabled = true;
        if (helperShapeProp.expressionError) throw new Error(helperShapeProp.expressionError);
        return helperShapeProp.valueAtTime(time, false).vertices;
    }

    // Returns [offsetX, offsetY, scaleX, scaleY] when the layer-to-comp mapping
    // is a plain axis-aligned scale + translation (no rotation, skew or
    // perspective, even through parents), or null otherwise.
    function getAxisAlignedCompMapping(layer, helperShapeProp, time) {
        var v = evaluateHelperPath(helperShapeProp,
            "var l = thisComp.layer(" + layer.index + ");" +
            "var p = [l.toComp([0,0]), l.toComp([1000,0]), l.toComp([0,1000]), l.toComp([1000,1000])];" +
            "createPath([[p[0][0],p[0][1]], [p[1][0],p[1][1]], [p[2][0],p[2][1]], [p[3][0],p[3][1]]], [], [], false);",
            time);
        var p0 = v[0], px = v[1], py = v[2], pxy = v[3];
        var sx = (px[0] - p0[0]) / 1000, skewY = (px[1] - p0[1]) / 1000;
        var sy = (py[1] - p0[1]) / 1000, skewX = (py[0] - p0[0]) / 1000;
        var tol = 1e-4 * Math.max(Math.abs(sx), Math.abs(sy));
        var perspectiveError = Math.abs(pxy[0] - (px[0] + py[0] - p0[0])) + Math.abs(pxy[1] - (px[1] + py[1] - p0[1]));
        if (Math.abs(sx) < 1e-3 || Math.abs(sy) < 1e-3) return null;
        if (Math.abs(skewX) > tol || Math.abs(skewY) > tol || perspectiveError > 0.01) return null;
        return [p0[0], p0[1], sx, sy];
    }

    function hasActiveEffects(layer) {
        try {
            var effects = layer.property("ADBE Effect Parade");
            for (var i = 1; i <= effects.numProperties; i++) {
                if (effects.property(i).enabled) return true;
            }
        } catch (e) {}
        return false;
    }

    // Creates a disposable duplicate of the layer to measure.
    // disableEffects: turns every effect off.
    // flatten: makes its layer space equal comp space (unparented, 2D,
    // no rotation, 100% scale, anchor and position at 0).
    function createMeasureDuplicate(layer, flatten, disableEffects) {
        var dup = layer.duplicate();
        dup.name = "NullSnap_TempCalc";
        if (dup.locked) dup.locked = false;

        if (disableEffects) {
            var effects = dup.property("ADBE Effect Parade");
            for (var e = 1; e <= effects.numProperties; e++) {
                try { effects.property(e).enabled = false; } catch (err) {}
            }
        }
        if (!flatten) return dup;

        dup.parent = null;
        if (dup.threeDLayer) dup.threeDLayer = false;
        try { dup.autoOrient = AutoOrientType.NO_AUTO_ORIENT; } catch (e) {}
        try { dup.motionBlur = false; } catch (e) {}

        var transform = dup.property("ADBE Transform Group");
        for (var i = 1; i <= transform.numProperties; i++) {
            var prop = transform.property(i);
            try { if (prop.canSetExpression) prop.expression = ""; } catch (e) {}
            try { while (prop.numKeys > 0) prop.removeKey(1); } catch (e) {}
        }

        function setStatic(matchName, scalar) {
            var prop = transform.property(matchName);
            if (!prop) return;
            try {
                var current = prop.value;
                if (current instanceof Array) {
                    var value = [];
                    for (var k = 0; k < current.length; k++) value.push(scalar);
                    prop.setValue(value);
                } else {
                    prop.setValue(scalar);
                }
            } catch (e) {}
        }

        setStatic("ADBE Anchor Point", 0);
        if (transform.property("ADBE Position").dimensionsSeparated) {
            setStatic("ADBE Position_0", 0);
            setStatic("ADBE Position_1", 0);
        } else {
            setStatic("ADBE Position", 0);
        }
        setStatic("ADBE Scale", 100);
        setStatic("ADBE Rotate Z", 0);
        return dup;
    }

    // Builds the measuring expression. mapping converts layer coordinates to
    // the layer's sampling space: sample = offset + scale * layer.
    // Each query asks for the total alpha coverage of a rectangle; every edge
    // is then located by a binary search over full-width (or full-height)
    // strips, which never misses thin or isolated content.
    function buildAlphaBoundsExpression(layerIndex, mapping) {
        var absScaleX = Math.abs(mapping[2]), absScaleY = Math.abs(mapping[3]);
        var searchRadius = ALPHA_SEARCH_RADIUS / Math.min(absScaleX, absScaleY);
        var tolerance = ALPHA_TOLERANCE / Math.max(absScaleX, absScaleY);
        return [
            "var l = thisComp.layer(" + layerIndex + ");",
            "var sr = l.sourceRectAtTime(time, true);",
            "var OX = " + mapping[0] + ", OY = " + mapping[1] + ", SX = " + mapping[2] + ", SY = " + mapping[3] + ";",
            "var EPS = " + ALPHA_COVERAGE_EPS + ", TOL = " + tolerance + ", FAR = " + searchRadius + ";",
            "var ASX = Math.abs(SX), ASY = Math.abs(SY);",
            "function coverage(x0, y0, x1, y1) {",
            "  if (x1 <= x0 || y1 <= y0) return 0;",
            "  var rw = ASX * (x1 - x0) / 2, rh = ASY * (y1 - y0) / 2;",
            "  return l.sampleImage([OX + SX * (x0 + x1) / 2, OY + SY * (y0 + y1) / 2], [rw, rh], true, time)[3] * 4 * rw * rh;",
            "}",
            "var X0 = sr.left - FAR, Y0 = sr.top - FAR, X1 = sr.left + sr.width + FAR, Y1 = sr.top + sr.height + FAR;",
            "var L, T, R, B, lo, hi, m, found = coverage(X0, Y0, X1, Y1) > EPS;",
            "if (found) {",
            "  lo = Y0; hi = Y1; while (hi - lo > TOL) { m = (lo + hi) / 2; if (coverage(X0, lo, X1, m) > EPS) hi = m; else lo = m; } T = lo;",
            "  lo = T;  hi = Y1; while (hi - lo > TOL) { m = (lo + hi) / 2; if (coverage(X0, m, X1, hi) > EPS) lo = m; else hi = m; } B = hi;",
            "  lo = X0; hi = X1; while (hi - lo > TOL) { m = (lo + hi) / 2; if (coverage(lo, T, m, B) > EPS) hi = m; else lo = m; } L = lo;",
            "  lo = L;  hi = X1; while (hi - lo > TOL) { m = (lo + hi) / 2; if (coverage(m, T, hi, B) > EPS) lo = m; else hi = m; } R = hi;",
            "} else {",
            "  L = sr.left; T = sr.top; R = sr.left + sr.width; B = sr.top + sr.height;",
            "}",
            "createPath([[L, T], [R, T], [R, B], [L, B], [found ? 1 : 0, 0]], [], [], true);"
        ].join("\n");
    }

    function getBoundingBox(layer, useAlphaBounds, helperShapeProp) {
        var comp = layer.containingComp;
        var currentTime = comp.time;
        var boundingBox = { valid: false, left: 0, top: 0, width: 0, height: 0 };

        if (useAlphaBounds && helperShapeProp) {
            var tempLayer = null;
            try {
                var isCR = false;
                try { isCR = layer.collapseTransformation; } catch (e) {}
                var isCompSpace = isCR || layer.matchName === "ADBE Vector Layer" || layer.matchName === "ADBE Text Layer";

                var mapping = [0, 0, 1, 1];
                var flatten = false;
                if (isCompSpace) {
                    var compMapping = getAxisAlignedCompMapping(layer, helperShapeProp, currentTime);
                    if (compMapping) mapping = compMapping;
                    else flatten = true;
                }

                // A non-flattened duplicate keeps the original transform, so
                // the mapping measured on the original still applies.
                var disableEffects = currentIgnoreEffects && hasActiveEffects(layer);
                var measureLayer = layer;
                if (flatten || disableEffects) {
                    tempLayer = createMeasureDuplicate(layer, flatten, disableEffects);
                    measureLayer = tempLayer;
                }

                var verts = evaluateHelperPath(helperShapeProp, buildAlphaBoundsExpression(measureLayer.index, mapping), currentTime);
                if (verts && verts.length >= 4) {
                    boundingBox.left = verts[0][0];
                    boundingBox.top = verts[0][1];
                    boundingBox.width = verts[1][0] - verts[0][0];
                    boundingBox.height = verts[2][1] - verts[0][1];
                    boundingBox.valid = true;
                    boundingBox.alphaEmpty = (verts.length > 4 && verts[4][0] === 0);
                    return boundingBox;
                }
            } catch (e) {
                // Fall through to geometric bounds.
            } finally {
                if (tempLayer) { try { tempLayer.remove(); } catch (e) {} }
            }
        }

        // Geometric bounds: used when alpha bounds weren't requested or the
        // measurement above failed.
        try {
            var sourceRect = layer.sourceRectAtTime(currentTime, false);
            boundingBox.width = sourceRect.width;
            boundingBox.height = sourceRect.height;
            boundingBox.left = sourceRect.left;
            boundingBox.top = sourceRect.top;
            boundingBox.valid = true;
        } catch (e) {}

        return boundingBox;
    }

    function getSelectionBounds(comp, layers, useAlphaBounds) {
        var result = { valid: false, left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity, is3D: false, zFront: Infinity, zCenter: 0, zBack: -Infinity, emptyAlphaLayers: [] };
        if (layers.length === 0) return result;

        var time = comp.time;
        var any3D = false;

        for (var i = 0; i < layers.length; i++) {
            if (layers[i].threeDLayer) {
                any3D = true;
                break;
            }
        }

        var tempFxLayer = comp.layers.addShape();
        tempFxLayer.name = "Temp_Bounds_Calculator";
        tempFxLayer.enabled = false;
        tempFxLayer.selected = false; // prevents the layer outline from flashing

        var fxMatchName = any3D ? "ADBE Point3D Control" : "ADBE Point Control";
        var tempFx = tempFxLayer.property("ADBE Effect Parade").addProperty(fxMatchName);
        var tempProp = tempFx.property(1);

        // Alpha-bounds mode reuses this same layer as the shape-sampling
        // surface (see getBoundingBox), so only one extra layer is ever created.
        var helperShapeProp = null;
        if (useAlphaBounds) {
            var shapeGroup = tempFxLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Shape - Group");
            helperShapeProp = shapeGroup.property("ADBE Vector Shape");
        }

        // sampleImage() only returns exact averages at 32 bpc (see getBoundingBox);
        // the original depth is restored in `finally`.
        var originalBitDepth = null;
        if (useAlphaBounds && app.project.bitsPerChannel !== 32) {
            originalBitDepth = app.project.bitsPerChannel;
            app.project.bitsPerChannel = 32;
        }

        var progressWin = null;
        var progressBar = null;
        if (useAlphaBounds && layers.length >= 10) {
            try {
                progressWin = new Window("palette", "Null Snap", undefined, {closeButton: false});
                progressWin.add("statictext", undefined, "Calculating True Alpha\u2026");
                progressBar = progressWin.add("progressbar", undefined, 0, layers.length);
                progressBar.preferredSize.width = 220;
                progressWin.center();
                progressWin.show();
                progressWin.update();
            } catch (e) {
                progressWin = null;
                progressBar = null;
            }
        }

        try {
            for (var i = 0; i < layers.length; i++) {
                if (progressBar) {
                    progressBar.value = i;
                    progressWin.update();
                }
                var layer = layers[i];

                var rect = getBoundingBox(layer, useAlphaBounds, helperShapeProp);
                if (!rect.valid) continue;
                if (useAlphaBounds && rect.alphaEmpty) result.emptyAlphaLayers.push(layer.name);

                var corners = [
                    [rect.left, rect.top, 0],
                    [rect.left + rect.width, rect.top, 0],
                    [rect.left, rect.top + rect.height, 0],
                    [rect.left + rect.width, rect.top + rect.height, 0]
                ];

                for (var c = 0; c < corners.length; c++) {
                    if (any3D) {
                        tempProp.expression = "try{ thisComp.layer(" + layer.index + ").toWorld([" + corners[c][0] + "," + corners[c][1] + ",0]); }catch(e){ [0,0,0]; }";
                    } else {
                        tempProp.expression = "try{ thisComp.layer(" + layer.index + ").toComp([" + corners[c][0] + "," + corners[c][1] + ",0]); }catch(e){ [0,0,0]; }";
                    }

                    var wp = tempProp.value;

                    if (wp[0] < result.left) result.left = wp[0];
                    if (wp[0] > result.right) result.right = wp[0];
                    if (wp[1] < result.top) result.top = wp[1];
                    if (wp[1] > result.bottom) result.bottom = wp[1];

                    if (any3D) {
                        var z = (wp.length > 2) ? wp[2] : 0;
                        if (z < result.zFront) result.zFront = z;
                        if (z > result.zBack) result.zBack = z;
                    }
                    result.valid = true;
                }
            }
        } finally {
            if (progressWin) { try { progressWin.close(); } catch (e) {} }
            tempFxLayer.remove();
            if (originalBitDepth !== null) { try { app.project.bitsPerChannel = originalBitDepth; } catch (e) {} }
        }

        if (result.valid) {
            result.is3D = any3D;
            if (any3D) {
                if (result.zFront === Infinity) result.zFront = 0;
                if (result.zBack === -Infinity) result.zBack = 0;
                result.zCenter = (result.zFront + result.zBack) / 2;
            }
        }
        return result;
    }

    // Returns the world XY, at depth z, that the camera projects onto the given
    // comp point, or the comp point itself if no such point is found. A
    // temporary 3D layer at that depth (anchor at its origin, no rotation)
    // makes its layer space equal to world space shifted by z; its toComp(),
    // which includes the camera, is then inverted with Newton's method. A shape
    // layer is used because a null would leave its solid in the project.
    function compPointToWorld(comp, point, z) {
        var probe = comp.layers.addShape();
        try {
            probe.name = "NullSnap_TempProbe";
            probe.enabled = false;
            probe.selected = false;
            probe.threeDLayer = true;
            var transform = probe.property("ADBE Transform Group");
            transform.property("ADBE Anchor Point").setValue([0, 0, 0]);
            transform.property("ADBE Position").setValue([0, 0, z]);
            var fx = probe.property("ADBE Effect Parade").addProperty("ADBE Point3D Control");
            fx.property(1).expression =
                "var t = [" + point[0] + "," + point[1] + "];\n" +
                "var p = [t[0], t[1]], ex = 1, ey = 1;\n" +
                "for (var i = 0; i < 30; i++) {\n" +
                "  var c = toComp([p[0], p[1], 0]);\n" +
                "  ex = c[0] - t[0]; ey = c[1] - t[1];\n" +
                "  if (Math.abs(ex) < 1e-4 && Math.abs(ey) < 1e-4) break;\n" +
                "  var cx = toComp([p[0] + 1, p[1], 0]), cy = toComp([p[0], p[1] + 1, 0]);\n" +
                "  var a = cx[0] - c[0], b = cy[0] - c[0], cc = cx[1] - c[1], d = cy[1] - c[1];\n" +
                "  var det = a * d - b * cc;\n" +
                "  if (!(Math.abs(det) > 1e-12)) break;\n" +
                "  p = [p[0] - (d * ex - b * ey) / det, p[1] - (a * ey - cc * ex) / det];\n" +
                "}\n" +
                "[p[0], p[1], (Math.abs(ex) < 0.01 && Math.abs(ey) < 0.01) ? 1 : 0];";
            var world = fx.property(1).value;
            if (fx.property(1).expressionError || world[2] !== 1) return [point[0], point[1]];
            return [world[0], world[1]];
        } catch (e) {
            return [point[0], point[1]];
        } finally {
            probe.remove();
        }
    }

    function getCompBounds(comp) {
        return { valid: true, left: 0, top: 0, right: comp.width, bottom: comp.height, is3D: false, zFront: 0, zCenter: 0, zBack: 0 };
    }

    // Earliest inPoint and latest outPoint across the selection
    function getSelectionTimeRange(comp, layers) {
        if (layers.length === 0) {
            return { inPoint: 0, outPoint: comp.duration };
        }
        var minIn = layers[0].inPoint;
        var maxOut = layers[0].outPoint;
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].inPoint < minIn) minIn = layers[i].inPoint;
            if (layers[i].outPoint > maxOut) maxOut = layers[i].outPoint;
        }
        return { inPoint: minIn, outPoint: maxOut };
    }

    // Applies the target in/out points in two steps
    function setLayerTimeRange(layer, newInPoint, newOutPoint) {
        var targetDuration = newOutPoint - newInPoint;
        layer.outPoint = layer.inPoint + targetDuration;
        var shift = newInPoint - layer.inPoint;
        layer.startTime += shift;
    }

    function getBoundsPoint(b, anchorId) {
        var cx = (b.left + b.right) / 2;
        var cy = (b.top + b.bottom) / 2;
        switch (anchorId) {
            case "topLeft": return [b.left, b.top];
            case "topCenter": return [cx, b.top];
            case "topRight": return [b.right, b.top];
            case "midLeft": return [b.left, cy];
            case "center": return [cx, cy];
            case "midRight": return [b.right, cy];
            case "bottomLeft": return [b.left, b.bottom];
            case "bottomCenter": return [cx, b.bottom];
            case "bottomRight": return [b.right, b.bottom];
        }
        return [cx, cy];
    }

    function uniqueLayerName(comp, baseName) {
        var counter = 1;
        while (comp.layer(baseName + " " + counter) !== null) {
            counter++;
        }
        return baseName + " " + counter;
    }

    // -------------------------------------------------------------------
    // Null controls
    // -------------------------------------------------------------------
    // The null's controls (Show Stroke, Anchor Point, Null Size) are grouped
    // in a single "Null Snap" pseudo effect. Scripts can't define pseudo
    // effects, but an animation preset (.ffx) can carry the definition, so the
    // preset is embedded below, written to disk on first use and applied with
    // applyPreset(). If any step fails, the controls are created as three
    // native expression controls with the same names. Anchor Snap recognizes
    // both kinds of null.
    // After Effects caches a pseudo effect definition by its match name for
    // the whole session: a changed definition needs a new match name.
    var CONTROLS_MATCH_NAME = "Pseudo/NullSnap_v1";
    var CONTROLS_EFFECT_NAME = "Null Snap";
    var CONTROLS_PRESET_FILE_NAME = "Null Snap Controls v1.ffx";

    // Returns the preset file, writing it if needed, or null if it can't be
    // written (e.g. "Allow Scripts to Write Files" is off).
    function getControlsPresetFile() {
        var folderPaths = [Folder.userData.fsName + "/Null Snap", Folder.temp.fsName];
        for (var i = 0; i < folderPaths.length; i++) {
            try {
                var folder = new Folder(folderPaths[i]);
                if (!folder.exists && !folder.create()) continue;
                var file = new File(folder.fsName + "/" + CONTROLS_PRESET_FILE_NAME);
                if (file.exists && file.length === CONTROLS_PRESET_DATA.length) return file;
                file.encoding = "BINARY";
                if (!file.open("w")) continue;
                file.write(CONTROLS_PRESET_DATA);
                file.close();
                file = new File(file.fsName);
                if (file.exists && file.length === CONTROLS_PRESET_DATA.length) return file;
            } catch (e) {}
        }
        return null;
    }

    // Adds the "Null Snap" pseudo effect to the layer and returns it, or null
    // on failure. applyPreset() acts on the selected layers of the active
    // comp, not on the layer it's called on, so the layer is selected alone
    // for the call and the previous selection is restored afterwards.
    function addPseudoControls(layer) {
        var file = getControlsPresetFile();
        if (!file) return null;

        var comp = layer.containingComp;
        var effects = layer.property("ADBE Effect Parade");
        var countBefore = effects.numProperties;
        var previousSelection = [];
        var i;
        for (i = 0; i < comp.selectedLayers.length; i++) previousSelection.push(comp.selectedLayers[i]);

        try {
            var selectedProps = comp.selectedProperties;
            for (i = selectedProps.length - 1; i >= 0; i--) {
                try { selectedProps[i].selected = false; } catch (e) {}
            }
            for (i = 0; i < previousSelection.length; i++) previousSelection[i].selected = false;
            layer.selected = true;
            layer.applyPreset(file);
        } catch (e) {
        } finally {
            try { layer.selected = false; } catch (e) {}
            for (i = 0; i < previousSelection.length; i++) {
                try { previousSelection[i].selected = true; } catch (e) {}
            }
        }

        var controls = null;
        try {
            if (effects.numProperties === countBefore + 1) {
                var fx = effects.property(countBefore + 1);
                if (fx.matchName === CONTROLS_MATCH_NAME && fx.property("Show Stroke") &&
                    fx.property("Anchor Point") && fx.property("Null Size")) {
                    controls = fx;
                }
            }
        } catch (e) {}

        if (!controls) {
            for (i = effects.numProperties; i > countBefore; i--) {
                try { effects.property(i).remove(); } catch (e) {}
            }
        }
        return controls;
    }

    // Creates the null's controls and returns the properties plus the
    // expression references used by the null's shape.
    function addNullControls(layer) {
        var effects = layer.property("ADBE Effect Parade");
        var pseudo = addPseudoControls(layer);
        if (pseudo) {
            var ref = 'effect("' + CONTROLS_EFFECT_NAME + '")';
            return {
                showStroke: pseudo.property("Show Stroke"),
                anchorPoint: pseudo.property("Anchor Point"),
                nullSize: pseudo.property("Null Size"),
                showStrokeRef: ref + '("Show Stroke")',
                anchorPointRef: ref + '("Anchor Point")',
                nullSizeRef: ref + '("Null Size")'
            };
        }

        effects.addProperty("ADBE Checkbox Control").name = "Show Stroke";

        var menuProp = effects.addProperty("ADBE Dropdown Control").property(1);
        if (typeof menuProp.setPropertyParameters === "function") {
            menuProp = menuProp.setPropertyParameters(ANCHOR_LABELS);
        }
        menuProp.propertyGroup(1).name = "Anchor Point";

        effects.addProperty("ADBE Slider Control").name = "Null Size";

        // Adding an effect invalidates references to the layer's other
        // effects, so the properties are looked up once all are in place.
        return {
            showStroke: effects.property("Show Stroke").property(1),
            anchorPoint: effects.property("Anchor Point").property(1),
            nullSize: effects.property("Null Size").property(1),
            showStrokeRef: 'effect("Show Stroke")(1)',
            anchorPointRef: 'effect("Anchor Point")(1)',
            nullSizeRef: 'effect("Null Size")(1)'
        };
    }

    // Animation preset with the "Null Snap" pseudo effect definition.
    var CONTROLS_PRESET_DATA =
        "RIFX\x00\x00\x0D\xBEFaFXhead\x00\x00\x00\x10\x00\x00\x00\x03\x00\x00\x00\x5C\x00\x00\x00\x0E\x00" +
        "\x7F\x00\x00LIST\x00\x00\x0D\x9Abescbeso\x00\x00\x008\x00\x00\x00\x01\x00\x00\x00\x01\x00\x00" +
        "\x00\x00\x00\x00x\x00\x00\x1E\x00\x00\x00\x00\x00\x04\x00\x01\x00\x01\x07\x80\x048?\xF0\x00\x00" +
        "\x00\x00\x00\x00?\xF0\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\xFF\xFF\xFF\xFFLIST\x00\x00\x00" +
        "\xACtdsptdot\x00\x00\x00\x04\xFF\xFF\xFF\xFFtdpl\x00\x00\x00\x04\x00\x00\x00\x02LIST\x00\x00\x00" +
        "@tdsitdix\x00\x00\x00\x04\xFF\xFF\xFF\xFFtdmn\x00\x00\x00(ADBE Effect Parade\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x00@tdsitdix" +
        "\x00\x00\x00\x04\x00\x00\x00\x02tdmn\x00\x00\x00(Pseudo/NullSnap_v1\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00tdsn\x00\x00\x00\x11Utf8\x00\x00\x00" +
        "\x09Null Snap\x00LIST\x00\x00\x00dtdsptdot\x00\x00\x00\x04\xFF\xFF\xFF\xFFtdpl\x00\x00\x00\x04" +
        "\x00\x00\x00\x01LIST\x00\x00\x00@tdsitdix\x00\x00\x00\x04\xFF\xFF\xFF\xFFtdmn\x00\x00\x00(ADBE E" +
        "nd of path sentinel\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x0C" +
        "\x14sspcfnam\x00\x00\x00\x08Utf8\x00\x00\x00\x00LIST\x00\x00\x04\x8EparTparn\x00\x00\x00\x04\x00" +
        "\x00\x00\x05tdmn\x00\x00\x00(Pseudo/NullSnap_v1-0000\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00pard\x00\x00\x00\x94\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00tdmn\x00\x00\x00(Pseudo/NullSnap_v1-" +
        "0001\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00pard\x00\x00\x00\x94\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x04Show Stroke\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00pdnm\x00\x00\x00\x09" +
        "Utf8\x00\x00\x00\x00\x00\x00tdmn\x00\x00\x00(Pseudo/NullSnap_v1-0002\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00pard\x00\x00\x00\x94\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x07Anchor Point\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x01\x00\x09\x00\x05\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00pdnm\x00\x00\x00gUtf8\x00\x00\x00^Top Left|Top Center|To" +
        "p Right|Mid Left|Center|Mid Right|Bottom Left|Bottom Center|Bottom Right\x00\x00tdmn\x00\x00\x00" +
        "(Pseudo/NullSnap_v1-0003\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00pard" +
        "\x00\x00\x00\x94\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x0ANull Size\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00G\xC3P\x00\x00\x00\x00\x00C\xFA\x00\x00B\xC8\x00\x00\x00" +
        "\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00tdmn" +
        "\x00\x00\x00(ADBE Effect Built In Params\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00pard" +
        "\x00\x00\x00\x94\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x09\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x07Jtdgptdsb\x00\x00\x00\x04\x00\x00\x00\x01tdsn" +
        "\x00\x00\x00\x11Utf8\x00\x00\x00\x09Null Snap\x00tdmn\x00\x00\x00(Pseudo/NullSnap_v1-0000\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x00\xF6tdbstdsb\x00" +
        "\x00\x00\x04\x00\x00\x00\x03tdsn\x00\x00\x00\x11Utf8\x00\x00\x00\x09Null Snap\x00tdb4\x00\x00" +
        "\x00|\xDB\x99\x00\x01\x00\x01\x00\x00\x00\x01\x00\x04\x00\x00x\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x04\x04\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00cdat\x00\x00\x00(\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00tdpi\x00\x00\x00\x04\x00\x00\x00\x0Ctdps\x00\x00\x00\x04\x00\x00\x00\x00tdmn\x00\x00\x00" +
        "(Pseudo/NullSnap_v1-0001\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST" +
        "\x00\x00\x00\xE0tdbstdsb\x00\x00\x00\x04\x00\x00\x00\x01tdsn\x00\x00\x00\x13Utf8\x00\x00\x00\x0B" +
        "Show Stroke\x00tdb4\x00\x00\x00|\xDB\x99\x00\x01\x00\x01\x00\x00\x00\x01\x00\x04\x00\x00x\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x04\x04\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00cdat\x00\x00\x00(\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00tdmn\x00\x00\x00(Pseudo/NullSnap_v1-0002\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x00\xE0tdbstdsb\x00\x00\x00\x04\x00" +
        "\x00\x00\x01tdsn\x00\x00\x00\x14Utf8\x00\x00\x00\x0CAnchor Pointtdb4\x00\x00\x00|\xDB\x99\x00" +
        "\x01\x00\x01\x00\x00\x00\x01\x00\x04\x00\x00x\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x04\x04\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00cdat\x00\x00\x00(@\x14\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00tdmn\x00\x00" +
        "\x00(Pseudo/NullSnap_v1-0003\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "LIST\x00\x00\x00\xFEtdbstdsb\x00\x00\x00\x04\x00\x00\x00\x01tdsn\x00\x00\x00\x11Utf8\x00\x00\x00" +
        "\x09Null Size\x00tdb4\x00\x00\x00|\xDB\x99\x00\x01\x00\x01\x00\x00\xFF\xFF\x00\xFF\x00\x00x\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x08\x09\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00cdat\x00\x00\x00(@Y\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00tdum\x00\x00\x00\x08\x00\x00\x00\x00\x00\x00\x00\x00tduM\x00\x00\x00" +
        "\x08@\x7F@\x00\x00\x00\x00\x00tdmn\x00\x00\x00(ADBE Effect Built In Params\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x02$tdgptdsb\x00\x00\x00\x04\x00\x00\x00\x01tdsn" +
        "\x00\x00\x00\x1CUtf8\x00\x00\x00\x13Compositing Options\x00tdmn\x00\x00\x00(ADBE Effect Mask Par" +
        "ade\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x00Vtdgptdsb" +
        "\x00\x00\x00\x04\x00\x00\x00\x01tdsn\x00\x00\x00\x0EUtf8\x00\x00\x00\x06-_0_/-tdmn\x00\x00\x00(A" +
        "DBE Group End\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00tdmn\x00\x00\x00(ADBE Effect Mask Opacity\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00LIST\x00\x00\x00\xFAtdbstdsb\x00\x00\x00\x04\x00\x00\x00\x01" +
        "tdsn\x00\x00\x00\x0EUtf8\x00\x00\x00\x06-_0_/-tdb4\x00\x00\x00|\xDB\x99\x00\x01\x00\x01\x00\x00" +
        "\xFF\xFF\xFF\xFF\x00\x00x\x00?\x1A6\xE2\xEB\x1CC-?\xF0\x00\x00\x00\x00\x00\x00?\xF0\x00\x00\x00" +
        "\x00\x00\x00?\xF0\x00\x00\x00\x00\x00\x00?\xF0\x00\x00\x00\x00\x00\x00\x00\x00\x00\x08\x09\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00cdat\x00\x00\x00(@Y\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00tdum\x00\x00\x00\x08\x00\x00\x00\x00\x00\x00\x00\x00tduM\x00" +
        "\x00\x00\x08@Y\x00\x00\x00\x00\x00\x00tdmn\x00\x00\x00(ADBE Group End\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00tdmn\x00\x00\x00" +
        "(ADBE Group End\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00\x00\x00\x00pgui\x00\x00\x00\x10\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00" +
        "\x00\x00\x00";

    function createAnchorNull(comp, anchorId, positionValue, is3D, baseName, finalLabelColorIdx) {
        var intendedName = uniqueLayerName(comp, baseName);

        var newNull = comp.layers.addShape();
        newNull.name = "Temp_Creation_Name";
        newNull.selected = false;

        if (is3D) newNull.threeDLayer = true;
        newNull.position.setValue(positionValue);

        var controls = addNullControls(newNull);
        controls.showStroke.setValue(currentNullVisibility === 1 ? 1 : 0);
        controls.anchorPoint.setValue(currentNullOrigin === 1 ? ANCHOR_INDEX.center : ANCHOR_INDEX[anchorId]);
        controls.nullSize.setValue(DEFAULT_NULL_SIZE);

        var contents = newNull.property("ADBE Root Vectors Group");

        var rectPath = contents.addProperty("ADBE Vector Shape - Rect");
        rectPath.name = "Null Rect";
        rectPath.property("ADBE Vector Rect Size").expression =
            "var s = Math.abs(" + controls.nullSizeRef + ");\n[s, s];";
        rectPath.property("ADBE Vector Rect Position").expression =
            "var s = Math.abs(" + controls.nullSizeRef + ");\n" +
            "var idx = Math.round(" + controls.anchorPointRef + ");\n" +
            "var offsets = [\n" +
            "    [ s/2,  s/2], [ 0,  s/2], [-s/2,  s/2],\n" +
            "    [ s/2,    0], [ 0,    0], [-s/2,    0],\n" +
            "    [ s/2, -s/2], [ 0, -s/2], [-s/2, -s/2]\n" +
            "];\n" +
            "offsets[idx - 1] || [0, 0];";

        var stroke = contents.addProperty("ADBE Vector Graphic - Stroke");

        var finalStrokeColor = AE_LABEL_COLORS[finalLabelColorIdx];
        stroke.property("ADBE Vector Stroke Color").setValue(finalStrokeColor);

        stroke.property("ADBE Vector Stroke Width").setValue(2);
        var scaleInvariantExpr = "value / Math.max(length(toComp([0,0]), toComp([0.7071,0.7071])), 0.001);";
        stroke.property("ADBE Vector Stroke Width").expression = scaleInvariantExpr;
        stroke.property("ADBE Vector Stroke Opacity").expression = controls.showStrokeRef + " == 1 ? 100 : 0;";

        var dashesGroup = stroke.property("ADBE Vector Stroke Dashes");
        var dashProp = dashesGroup.addProperty("ADBE Vector Stroke Dash 1");
        dashProp.setValue(1);

        newNull.guideLayer = true;

        var cleanNull = newNull.duplicate();
        newNull.remove();
        cleanNull.name = intendedName;
        cleanNull.selected = false;

        cleanNull.label = finalLabelColorIdx;
        cleanNull.comment = "NullSnap";

        return cleanNull;
    }

    function handleAnchorClick(anchorId) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            alert("Null Snap: select or open a composition first.");
            return;
        }

        var emptyAlphaLayers = [];
        app.beginUndoGroup("Null Snap - Create Anchor Null");
        try {
            var shiftHeld = false;
            var ctrlHeld = false;
            try {
                var kb = ScriptUI.environment.keyboardState;
                shiftHeld = kb.shiftKey;
                ctrlHeld = kb.ctrlKey || kb.metaKey;
            } catch (e) {}

            var selectedLayers = [];
            for (var i = 0; i < comp.selectedLayers.length; i++) {
                selectedLayers.push(comp.selectedLayers[i]);
            }

            // With Shift the selection is only needed for its 3D depth, so
            // alpha bounds are skipped.
            var selectionBounds = getSelectionBounds(comp, selectedLayers, ctrlHeld && !shiftHeld);
            emptyAlphaLayers = selectionBounds.emptyAlphaLayers;
            var useCompBounds = shiftHeld || !selectionBounds.valid;
            var bounds = useCompBounds ? getCompBounds(comp) : selectionBounds;

            var is3D = selectionBounds.valid ? selectionBounds.is3D : false;
            var targetZ = 0;

            if (is3D) {
                if (currentDepthPos === 0) targetZ = selectionBounds.zFront;
                else if (currentDepthPos === 2) targetZ = selectionBounds.zBack;
                else targetZ = selectionBounds.zCenter;
            }

            var xy = getBoundsPoint(bounds, anchorId);
            // Comp bounds are screen positions: for a 3D null, find the world
            // point at the chosen depth that appears at that screen position.
            if (is3D && useCompBounds) xy = compPointToWorld(comp, xy, targetZ);
            var positionValue = is3D ? [xy[0], xy[1], targetZ] : [xy[0], xy[1]];

            var finalLabelIdx = currentLabelColor;
            if (currentInheritLabel && selectedLayers.length > 0) {
                var firstLabel = selectedLayers[0].label;
                var allMatch = true;
                for (var j = 1; j < selectedLayers.length; j++) {
                    if (selectedLayers[j].label !== firstLabel) {
                        allMatch = false;
                        break;
                    }
                }
                if (allMatch) {
                    finalLabelIdx = firstLabel;
                }
            }

            var selectedIDs = {};
            for (var i = 0; i < selectedLayers.length; i++) {
                selectedIDs[selectedLayers[i].index] = true;
            }

            var topHierarchyLayers = [];
            for (var i = 0; i < selectedLayers.length; i++) {
                var layer = selectedLayers[i];
                var p = layer.parent;
                var parentIsSelected = p ? (selectedIDs[p.index] === true) : false;

                if (!parentIsSelected) {
                    topHierarchyLayers.push(layer);
                }
            }

            var layersToCheck = currentPreserveHierarchy ? topHierarchyLayers : selectedLayers;

            var hasSharedParent = false;
            var sharedParent = null;

            if (currentDetectShared && layersToCheck.length > 0) {
                sharedParent = layersToCheck[0].parent;
                hasSharedParent = (sharedParent !== null);

                if (hasSharedParent) {
                    for (var i = 1; i < layersToCheck.length; i++) {
                        if (layersToCheck[i].parent !== sharedParent) {
                            hasSharedParent = false;
                            break;
                        }
                    }
                }
            }

            var baseNullName = hasSharedParent ? "Sub-Null" : "Null";

            var newNull = createAnchorNull(
                comp,
                anchorId,
                positionValue,
                is3D,
                baseNullName,
                finalLabelIdx
            );

            var timeRange = getSelectionTimeRange(comp, selectedLayers);
            setLayerTimeRange(newNull, timeRange.inPoint, timeRange.outPoint);

            if (selectedLayers.length > 0) {
                var topMostIndex = comp.numLayers + 1;
                var topMostLayer = null;
                for (var i = 0; i < selectedLayers.length; i++) {
                    if (selectedLayers[i].index < topMostIndex) {
                        topMostIndex = selectedLayers[i].index;
                        topMostLayer = selectedLayers[i];
                    }
                }
                if (topMostLayer) {
                    newNull.moveBefore(topMostLayer);
                }
            }

            if (hasSharedParent) {
                newNull.parent = sharedParent;
            }

            var layersToParent = currentPreserveHierarchy ? topHierarchyLayers : selectedLayers;
            for (var i = 0; i < layersToParent.length; i++) {
                layersToParent[i].parent = newNull;
            }

            app.project.toolType = ToolType.Tool_Arrow;

            var selProps = comp.selectedProperties;
            for (var p = 0; p < selProps.length; p++) {
                selProps[p].selected = false;
            }

            for (var i = 0; i < comp.selectedLayers.length; i++) {
                comp.selectedLayers[i].selected = false;
            }
            newNull.selected = true;

        } catch (err) {
            alert("Null Snap error: " + err.toString());
        }
        app.endUndoGroup();

        if (emptyAlphaLayers.length) {
            alert("Null Snap: No pixels with alpha were detected in: " + emptyAlphaLayers.join(", ") + ".\nTheir layer bounds were used instead.", "Null Snap");
        }
    }

    // -------------------------------------------------------------------
    // Updates
    // -------------------------------------------------------------------
    // The script only goes online when the user clicks "check for updates" in
    // the About window. It reads version.json from the latest GitHub release
    // and, if there is a newer version and the user accepts, downloads it,
    // checks that it is complete and writes it over this file. Transfers use
    // curl (included in macOS and Windows 10 or later) because ExtendScript's
    // Socket has no HTTPS support.
    var SCRIPT_NAME = "Null Snap";
    var SCRIPT_ID = "NullSnap"; // Name of the release asset and of the entry in version.json.
    var SCRIPT_FILE = new File($.fileName);
    var RELEASE_PAGE_URL = "https://github.com/fedeparodiblend/anchor-null-snap/releases/latest";
    var DOWNLOAD_URL = RELEASE_PAGE_URL + "/download/";
    var installedVersion = scriptversion; // Differs from scriptversion after an update, until the panel is reopened.

    function isFileAndNetworkAccessAllowed() {
        var key = "Pref_SCRIPTING_FILE_NETWORK_SECURITY";
        // The section name depends on the After Effects version.
        var sections = ["Main Pref Section v2", "Main Pref Section"];
        for (var i = 0; i < sections.length; i++) {
            try {
                if (app.preferences.havePref(sections[i], key)) {
                    return app.preferences.getPrefAsLong(sections[i], key) === 1;
                }
            } catch (e) {}
        }
        return true; // Unknown: let the download itself succeed or fail.
    }

    function quoteArgument(text) {
        return isMac ? "'" + text.replace(/'/g, "'\\''") + "'" : "\"" + text + "\"";
    }

    // Returns the file's content, or null if it can't be read.
    function readFile(file) {
        file.encoding = "BINARY";
        if (!file.open("r")) return null;
        var content = file.read();
        file.close();
        return content;
    }

    // Overwrites the file and reads it back to confirm that it was written.
    function writeFile(file, content) {
        file.encoding = "BINARY";
        if (!file.open("w")) return false;
        file.write(content);
        file.close();
        return readFile(file) === content;
    }

    // Returns the content of the URL, or null if the download fails.
    function download(url) {
        var file = new File(Folder.temp.fsName + "/" + SCRIPT_ID + "-download.tmp");
        var content = null;
        try {
            if (file.exists) file.remove();
            system.callSystem((isMac ? "/usr/bin/curl" : "curl.exe") +
                " --fail --silent --location --proto " + quoteArgument("=https") +
                " --connect-timeout 10 --max-time 60" +
                " --output " + quoteArgument(file.fsName) + " " + quoteArgument(url));
            if (file.exists) {
                content = readFile(file);
                file.remove();
            }
        } catch (e) {}
        return content;
    }

    // Reads this script's entry in version.json: { version, size, notes }.
    function parseVersionInfo(json) {
        var entry = new RegExp("\"" + SCRIPT_ID + "\"\\s*:\\s*\\{([^}]*)\\}").exec(json);
        if (!entry) return null;
        var version = /"version"\s*:\s*"(\d+\.\d+\.\d+)"/.exec(entry[1]);
        var size = /"size"\s*:\s*(\d+)/.exec(entry[1]);
        var notes = /"notes"\s*:\s*"([^"]*)"/.exec(entry[1]);
        if (!version || !size) return null;
        return { version: version[1], size: parseInt(size[1], 10), notes: notes ? notes[1] : "" };
    }

    function isNewerVersion(candidate, current) {
        var a = candidate.split(".");
        var b = current.split(".");
        for (var i = 0; i < 3; i++) {
            var difference = parseInt(a[i], 10) - parseInt(b[i], 10);
            if (difference !== 0) return difference > 0;
        }
        return false;
    }

    function isThisScript(content) {
        return content !== null && content.indexOf("(function build" + SCRIPT_ID + "(thisObj)") !== -1;
    }

    // Keeps a copy of the current version in the user data folder, out of the
    // ScriptUI Panels folder, where it would be listed as another panel. The file
    // is written in place because that folder may not allow creating files.
    function replaceScriptFile(newContent) {
        try {
            var oldContent = readFile(SCRIPT_FILE);
            if (!isThisScript(oldContent)) return false;

            var backupFolder = new Folder(Folder.userData.fsName + "/" + SCRIPT_NAME);
            if (!backupFolder.exists && !backupFolder.create()) return false;
            var backupFile = new File(backupFolder.fsName + "/" + SCRIPT_NAME + " " + installedVersion + " backup.jsx");
            if (!writeFile(backupFile, oldContent)) return false;

            if (writeFile(SCRIPT_FILE, newContent)) return true;
            writeFile(SCRIPT_FILE, oldContent);
        } catch (e) {}
        return false;
    }

    function openURL(url) {
        try {
            system.callSystem((isMac ? "/usr/bin/open " : "cmd.exe /c start \"\" ") + quoteArgument(url));
        } catch (e) {}
    }

    function checkForUpdates() {
        if (!isFileAndNetworkAccessAllowed()) {
            alert("To check for updates, turn on \"Allow Scripts to Write Files and Access Network\" in After Effects' Scripting & Expressions settings.", SCRIPT_NAME);
            return;
        }

        var versionInfo = parseVersionInfo(download(DOWNLOAD_URL + "version.json") || "");
        if (!versionInfo) {
            alert("Couldn't check for updates. Check your internet connection and try again.", SCRIPT_NAME);
            return;
        }

        if (!isNewerVersion(versionInfo.version, installedVersion)) {
            alert(installedVersion === scriptversion ?
                SCRIPT_NAME + " " + scriptversion + " is up to date." :
                SCRIPT_NAME + " " + installedVersion + " is already installed. Close the panel and open it again to use it.", SCRIPT_NAME);
            return;
        }

        var question = SCRIPT_NAME + " " + versionInfo.version + " is available. You have " + installedVersion + ".\n\n" +
                       (versionInfo.notes ? versionInfo.notes + "\n\n" : "") + "Install it now?";
        if (!confirm(question, false, SCRIPT_NAME)) return;

        var newContent = download(DOWNLOAD_URL + SCRIPT_ID + ".jsx");
        var isComplete = isThisScript(newContent) && newContent.length === versionInfo.size &&
                         newContent.indexOf("var scriptversion = \"" + versionInfo.version + "\"") !== -1;
        if (!isComplete) {
            alert("The update couldn't be downloaded. Nothing was changed. Try again later.", SCRIPT_NAME);
            return;
        }

        if (replaceScriptFile(newContent)) {
            installedVersion = versionInfo.version;
            alert(SCRIPT_NAME + " " + installedVersion + " is installed. Close the panel and open it again to use it.", SCRIPT_NAME);
        } else if (confirm("The script file couldn't be replaced, probably because its folder is protected.\n\nOpen the download page to install the update by hand?", false, SCRIPT_NAME)) {
            openURL(RELEASE_PAGE_URL);
        }
    }

    // -------------------------------------------------------------------
    // About window (version, license, links and update check)
    // -------------------------------------------------------------------
    // Adds clickable, underlined text. It's a custom-drawn button because
    // ScriptUI has no hyperlink control.
    function addLink(parent, text, onClick) {
        var link = parent.add("iconbutton", undefined, undefined, { style: "toolbutton" });
        var textSize = link.graphics.measureString(text);
        link.preferredSize = [Math.ceil(textSize[0]), Math.ceil(textSize[1]) + 2];
        link.onDraw = function(drawState) {
            var gfx = this.graphics;
            var isHover = drawState && drawState.mouseOver;
            var pen = gfx.newPen(gfx.PenType.SOLID_COLOR, isHover ? [1, 1, 1, 1] : currentAccentColor, 1);
            gfx.drawString(text, pen, 0, 0);
            gfx.newPath();
            gfx.moveTo(0, this.size[1] - 1);
            gfx.lineTo(this.size[0], this.size[1] - 1);
            gfx.strokePath(pen);
        };
        link.onClick = onClick;
        return link;
    }

    function showAboutWindow() {
        var aboutWin = new Window("dialog", "About " + SCRIPT_NAME);
        aboutWin.orientation = "column";
        aboutWin.alignChildren = ["left", "top"];
        aboutWin.margins = 20;
        aboutWin.spacing = 12;

        aboutWin.add("statictext", undefined, SCRIPT_NAME + " " + scriptversion + ", created by Fede Parodi.");

        var licenseGroup = aboutWin.add("group");
        licenseGroup.orientation = "column";
        licenseGroup.alignChildren = ["left", "top"];
        licenseGroup.spacing = 4;
        licenseGroup.add("statictext", undefined, "It's free and provided as is, without warranty of any kind.");
        licenseGroup.add("statictext", undefined, "License: GNU GPL, version 3 or later.");

        var updateGroup = aboutWin.add("group");
        updateGroup.orientation = "row";
        updateGroup.spacing = 4;
        updateGroup.add("statictext", undefined, SCRIPT_NAME + " never connects to the internet unless you");
        addLink(updateGroup, "check for updates", checkForUpdates);

        var linkGroup = aboutWin.add("group");
        linkGroup.orientation = "row";
        linkGroup.spacing = 15;
        addLink(linkGroup, "Gumroad", function() { openURL("https://fedeparodi.gumroad.com"); });
        addLink(linkGroup, "GitHub", function() { openURL("https://github.com/fedeparodiblend/anchor-null-snap"); });

        var closeBtn = aboutWin.add("button", undefined, "Close");
        closeBtn.alignment = ["center", "top"];
        closeBtn.onClick = function() { aboutWin.close(); };

        aboutWin.center();
        aboutWin.show();
    }

    // -------------------------------------------------------------------
    // Preferences dialog
    // -------------------------------------------------------------------
    function showSettingsWindow() {
        var prefWin = new Window("dialog", "Preferences");
        prefWin.orientation = "column";
        prefWin.alignChildren = ["fill", "top"];
        prefWin.margins = 15;
        prefWin.spacing = 15;

        prefWin.onClose = function() { savePreferences(); };

        var LBL_W = 140;
        var CTRL_W = 150;

        var uiPanel = prefWin.add("panel", undefined, "UI Settings");
        uiPanel.orientation = "column";
        uiPanel.alignChildren = ["fill", "top"];
        uiPanel.margins = 15;
        uiPanel.spacing = 10;

        var sizeGroup = uiPanel.add("group");
        sizeGroup.orientation = "row";
        var sizeLbl = sizeGroup.add("statictext", undefined, "Grid Size:");
        sizeLbl.preferredSize.width = LBL_W;

        var sliderGroup = sizeGroup.add("group");
        sliderGroup.orientation = "row";
        sliderGroup.preferredSize.width = CTRL_W;
        var slider = sliderGroup.add("slider", undefined, currentIconSize, 12, 46);
        slider.preferredSize.width = 100;
        var sizeText = sliderGroup.add("statictext", undefined, Math.round(currentIconSize) + "px");

        slider.onChanging = function() {
            var val = Math.round(slider.value);
            sizeText.text = val + "px";
            currentIconSize = val;
            for (var i = 0; i < gridBtns.length; i++) {
                gridBtns[i].size = [val, val];
            }
            win.layout.layout(true);
            win.onResize();
            if (win.window) win.window.update();
        };

        var colorGroup = uiPanel.add("group");
        colorGroup.orientation = "row";
        var colorLbl = colorGroup.add("statictext", undefined, "Accent Color (HEX):");
        colorLbl.preferredSize.width = LBL_W;
        var hexInput = colorGroup.add("edittext", undefined, rgbToHex(currentAccentColor));
        hexInput.preferredSize.width = CTRL_W;

        hexInput.onChange = function() {
            var parsed = hexToRgb(this.text);
            if (parsed) {
                currentAccentColor = parsed;
                this.text = rgbToHex(parsed).toUpperCase();
                for (var i = 0; i < gridBtns.length; i++) {
                    gridBtns[i].size = [currentIconSize, currentIconSize];
                }
                win.layout.layout(true);
                win.onResize();
                if (win.window) win.window.update();
            } else {
                this.text = rgbToHex(currentAccentColor).toUpperCase();
            }
        };

        var alignGroup = uiPanel.add("group");
        alignGroup.orientation = "row";
        var alignLbl = alignGroup.add("statictext", undefined, "Grid Alignment:");
        alignLbl.preferredSize.width = LBL_W;
        var alignDrop = alignGroup.add("dropdownlist", undefined, ["Left", "Center", "Right"]);
        alignDrop.selection = currentGridAlign;
        alignDrop.preferredSize.width = CTRL_W;

        alignDrop.onChange = function() {
            currentGridAlign = this.selection.index;
            gridWrapper.alignChildren = [GRID_ALIGNMENTS[currentGridAlign], "top"];
            settingsWrapper.alignment = (currentGridAlign === 2) ? ["left", "top"] : ["right", "top"];
            win.layout.layout(true);
            win.onResize();
            if (win.window) win.window.update();
        };

        var nullSettingsPanel = prefWin.add("panel", undefined, "Null Settings");
        nullSettingsPanel.orientation = "column";
        nullSettingsPanel.alignChildren = ["fill", "top"];
        nullSettingsPanel.margins = 15;
        nullSettingsPanel.spacing = 10;

        var originGroup = nullSettingsPanel.add("group");
        originGroup.orientation = "row";
        var lblOrigin = originGroup.add("statictext", undefined, "Null Origin:");
        lblOrigin.preferredSize.width = LBL_W;
        var originDrop = originGroup.add("dropdownlist", undefined, ["Auto (recommended)", "Always Centered"]);
        originDrop.selection = currentNullOrigin;
        originDrop.preferredSize.width = CTRL_W;
        originDrop.helpTip = "Auto: the null sits inside the bounds, anchored at the clicked point.\nAlways Centered: the null is centered on that point.";
        originDrop.onChange = function() { currentNullOrigin = this.selection.index; };

        var visGroup = nullSettingsPanel.add("group");
        visGroup.orientation = "row";
        var lblVis = visGroup.add("statictext", undefined, "Null Visibility:");
        lblVis.preferredSize.width = LBL_W;
        var visDrop = visGroup.add("dropdownlist", undefined, ["Invisible", "Stroke (won't render)"]);
        visDrop.selection = currentNullVisibility;
        visDrop.preferredSize.width = CTRL_W;
        visDrop.onChange = function() { currentNullVisibility = this.selection.index; };

        var depthGroup = nullSettingsPanel.add("group");
        depthGroup.orientation = "row";
        var lblDepth = depthGroup.add("statictext", undefined, "3D Depth Position:");
        lblDepth.preferredSize.width = LBL_W;
        var depthDrop = depthGroup.add("dropdownlist", undefined, ["Front", "Center", "Back"]);
        depthDrop.selection = currentDepthPos;
        depthDrop.preferredSize.width = CTRL_W;
        depthDrop.helpTip = "Where the null is placed in Z when the selection includes 3D layers.";
        depthDrop.onChange = function() { currentDepthPos = this.selection.index; };

        var labelGroup = nullSettingsPanel.add("group");
        labelGroup.orientation = "row";
        var lblColorTxt = labelGroup.add("statictext", undefined, "Label Color:");
        lblColorTxt.preferredSize.width = LBL_W;

        var labelDropGroup = labelGroup.add("group");
        labelDropGroup.orientation = "row";
        labelDropGroup.preferredSize.width = CTRL_W;
        labelDropGroup.spacing = 10;

        var labelNames = ["None", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16"];
        var labelDrop = labelDropGroup.add("dropdownlist", undefined, labelNames);
        labelDrop.selection = currentLabelColor;
        labelDrop.preferredSize.width = 110;

        var swatch = labelDropGroup.add("group");
        swatch.preferredSize = [16, 16];
        swatch.onDraw = function() {
            var gfx = this.graphics;
            var colorToDraw = AE_LABEL_COLORS[currentLabelColor];
            var brush = gfx.newBrush(gfx.BrushType.SOLID_COLOR, colorToDraw);
            gfx.newPath();
            gfx.rectPath(0, 0, this.preferredSize[0], this.preferredSize[1]);
            gfx.fillPath(brush);
            var pen = gfx.newPen(gfx.PenType.SOLID_COLOR, [0.1, 0.1, 0.1, 1], 1);
            gfx.strokePath(pen);
        };

        labelDrop.onChange = function() {
            currentLabelColor = this.selection.index;
            swatch.hide();
            swatch.show();
        };

        var chkInheritLabel = nullSettingsPanel.add("checkbox", undefined, "Detect Label from Layers");
        chkInheritLabel.value = currentInheritLabel;
        chkInheritLabel.helpTip = "Use the selected layers' label color when they all share the same one.";
        chkInheritLabel.onClick = function() { currentInheritLabel = this.value; };

        var parentingPanel = prefWin.add("panel", undefined, "Parenting Options");
        parentingPanel.orientation = "column";
        parentingPanel.alignChildren = ["left", "top"];
        parentingPanel.margins = 15;
        parentingPanel.spacing = 10;

        var chkPreserve = parentingPanel.add("checkbox", undefined, "Preserve Internal Hierarchy");
        chkPreserve.value = currentPreserveHierarchy;
        chkPreserve.helpTip = "Parent only the top-level layers of the selection, keeping existing parent links inside it.";
        chkPreserve.onClick = function() { currentPreserveHierarchy = this.value; };

        var chkShared = parentingPanel.add("checkbox", undefined, "Create Sub-Nulls if Shared Parent");
        chkShared.value = currentDetectShared;
        chkShared.helpTip = "If all selected layers share a parent, the new null is parented to it as a Sub-Null.";
        chkShared.onClick = function() { currentDetectShared = this.value; };

        var alphaPanel = prefWin.add("panel", undefined, "True Alpha Mode");
        alphaPanel.orientation = "column";
        alphaPanel.alignChildren = ["left", "top"];
        alphaPanel.margins = 15;
        alphaPanel.spacing = 10;

        var chkIgnoreEffects = alphaPanel.add("checkbox", undefined, "Ignore effects (shadows, glows, blurs\u2026)");
        chkIgnoreEffects.value = currentIgnoreEffects;
        chkIgnoreEffects.helpTip = "Measure True Alpha Bounds without effects such as shadows or glows. Masks always count.";
        chkIgnoreEffects.onClick = function() { currentIgnoreEffects = this.value; };

        var btnGroup = prefWin.add("group");
        btnGroup.orientation = "row";
        btnGroup.alignment = ["center", "top"];

        var helpBtn = btnGroup.add("button", undefined, "\u22EF");
        helpBtn.preferredSize = [24, 24];
        helpBtn.helpTip = "About";
        helpBtn.onClick = showAboutWindow;

        var resetBtn = btnGroup.add("button", undefined, "Reset to Defaults");
        var closeBtn = btnGroup.add("button", undefined, "Close");

        resetBtn.onClick = function() {
            currentIconSize = DEFAULT_SIZE;
            currentAccentColor = DEFAULT_COLOR.slice();
            currentNullOrigin = DEFAULT_NULL_ORIGIN;
            currentNullVisibility = DEFAULT_NULL_VIS;
            currentPreserveHierarchy = DEFAULT_PRESERVE_HIERARCHY;
            currentDetectShared = DEFAULT_DETECT_SHARED;
            currentGridAlign = DEFAULT_GRID_ALIGN;
            currentLabelColor = DEFAULT_LABEL_COLOR;
            currentInheritLabel = DEFAULT_INHERIT_LABEL;
            currentDepthPos = DEFAULT_DEPTH_POS;
            currentIgnoreEffects = DEFAULT_IGNORE_EFFECTS;

            slider.value = DEFAULT_SIZE;
            sizeText.text = DEFAULT_SIZE + "px";
            hexInput.text = rgbToHex(currentAccentColor).toUpperCase();
            originDrop.selection = DEFAULT_NULL_ORIGIN;
            visDrop.selection = DEFAULT_NULL_VIS;
            depthDrop.selection = DEFAULT_DEPTH_POS;
            chkPreserve.value = DEFAULT_PRESERVE_HIERARCHY;
            chkShared.value = DEFAULT_DETECT_SHARED;
            chkIgnoreEffects.value = DEFAULT_IGNORE_EFFECTS;
            alignDrop.selection = DEFAULT_GRID_ALIGN;
            labelDrop.selection = DEFAULT_LABEL_COLOR;
            chkInheritLabel.value = DEFAULT_INHERIT_LABEL;

            for (var i = 0; i < gridBtns.length; i++) {
                gridBtns[i].size = [DEFAULT_SIZE, DEFAULT_SIZE];
            }

            gridWrapper.alignChildren = [GRID_ALIGNMENTS[DEFAULT_GRID_ALIGN], "top"];
            settingsWrapper.alignment = (DEFAULT_GRID_ALIGN === 2 ? ["left", "top"] : ["right", "top"]);

            swatch.hide();
            swatch.show();

            savePreferences();
            win.layout.layout(true);
            win.onResize();
            if (win.window) win.window.update();
        };

        closeBtn.onClick = function() { prefWin.close(); };
        prefWin.center();
        prefWin.show();
    }

    // -------------------------------------------------------------------
    // UI layout: a "stack" group overlays the grid and the floating
    // settings button so they can align independently.
    // -------------------------------------------------------------------
    var GRID_ALIGNMENTS = ["left", "center", "right"]; // Indexed by currentGridAlign.
    var PANEL_MARGIN = 10;
    var GRID_SPACING = 2;
    var SETTINGS_BTN_SIZE = 24;
    var SETTINGS_BTN_GAP = 5; // Minimum gap between the grid and the settings button.

    var mainStack = win.add("group");
    mainStack.orientation = "stack";
    mainStack.alignment = ["fill", "top"];
    mainStack.margins = 0;

    var gridWrapper = mainStack.add("group");
    gridWrapper.orientation = "row";
    gridWrapper.alignment = ["fill", "top"];
    gridWrapper.margins = 0;
    gridWrapper.alignChildren = [GRID_ALIGNMENTS[currentGridAlign], "top"];

    var gridContainer = gridWrapper.add("group");
    gridContainer.orientation = "column";
    gridContainer.spacing = GRID_SPACING;
    gridContainer.margins = PANEL_MARGIN;

    // -------------------------------------------------------------------
    // Grid button icon rendering
    // -------------------------------------------------------------------
    // Anchor ids, arranged as they appear in the grid.
    var ANCHOR_GRID = [
        ["topLeft", "topCenter", "topRight"],
        ["midLeft", "center", "midRight"],
        ["bottomLeft", "bottomCenter", "bottomRight"]
    ];

    // Draws a square on the button's anchor point and an "L" shaped guide on
    // each of the remaining corners.
    function drawAnchorButton(drawState) {
        var gfx = this.graphics;
        var w = this.size[0];
        var h = this.size[1];
        var isHover = drawState && drawState.mouseOver;
        var isPressed = isHover && drawState.leftButtonPressed;

        var bgBrush = gfx.newBrush(gfx.BrushType.SOLID_COLOR, [1, 1, 1, isHover ? 0.20 : 0.03]);
        gfx.newPath();
        gfx.rectPath(0, 0, w, h);
        gfx.fillPath(bgBrush);

        var inset = w / 6;
        var midX = w / 2;
        var midY = h / 2;
        var farX = w - inset;
        var farY = h - inset;
        var anchorPoints = {
            topLeft: [inset, inset],
            topCenter: [midX, inset],
            topRight: [farX, inset],
            midLeft: [inset, midY],
            center: [midX, midY],
            midRight: [farX, midY],
            bottomLeft: [inset, farY],
            bottomCenter: [midX, farY],
            bottomRight: [farX, farY]
        };
        var point = anchorPoints[this.anchorId];

        // Each guide points inwards from its corner: [anchor id, x direction, y direction].
        var guides = [
            ["topLeft", 1, 1],
            ["topRight", -1, 1],
            ["bottomLeft", 1, -1],
            ["bottomRight", -1, -1]
        ];
        var guidePen = gfx.newPen(gfx.PenType.SOLID_COLOR, [1, 1, 1, isHover ? 0.2 : 0.1], 1);
        var guideLength = inset;
        gfx.newPath();
        for (var i = 0; i < guides.length; i++) {
            var guide = guides[i];
            if (guide[0] === this.anchorId) continue;
            var corner = anchorPoints[guide[0]];
            gfx.moveTo(corner[0], corner[1] + guide[2] * guideLength);
            gfx.lineTo(corner[0], corner[1]);
            gfx.lineTo(corner[0] + guide[1] * guideLength, corner[1]);
        }
        gfx.strokePath(guidePen);

        var accentBrush = gfx.newBrush(gfx.BrushType.SOLID_COLOR, isPressed ? [0.1, 0.1, 0.1, 1] : currentAccentColor);
        var squareHalf = inset * 0.625;
        gfx.newPath();
        gfx.rectPath(point[0] - squareHalf, point[1] - squareHalf, squareHalf * 2, squareHalf * 2);
        gfx.fillPath(accentBrush);
    }

    // -------------------------------------------------------------------
    // Build the 3x3 grid of buttons
    // -------------------------------------------------------------------
    for (var r = 0; r < ANCHOR_GRID.length; r++) {
        var row = gridContainer.add("group");
        row.orientation = "row";
        row.spacing = GRID_SPACING;

        for (var c = 0; c < ANCHOR_GRID[r].length; c++) {
            var btn = row.add("iconbutton");
            btn.size = [currentIconSize, currentIconSize];
            btn.anchorId = ANCHOR_GRID[r][c];
            btn.onDraw = drawAnchorButton;

            btn.helpTip = "Click: Selection Bounds\n" +
                          modCtrl + "+Click: True Alpha Bounds\n" +
                          "Shift+Click: Composition Bounds\n" +
                          modAlt + "+Click: Settings";

            // Alt/Option+Click opens preferences instead.
            btn.onClick = function() {
                var altHeld = false;
                try {
                    altHeld = ScriptUI.environment.keyboardState.altKey;
                } catch (e) {}

                if (altHeld) {
                    showSettingsWindow();
                } else {
                    handleAnchorClick(this.anchorId);
                }
            };
            gridBtns.push(btn);
        }
    }

    // -------------------------------------------------------------------
    // Floating settings (gear) button, overlaid on top of the grid
    // -------------------------------------------------------------------
    var settingsWrapper = mainStack.add("group");
    settingsWrapper.alignment = (currentGridAlign === 2) ? ["left", "top"] : ["right", "top"];
    settingsWrapper.margins = PANEL_MARGIN;

    var settingsBtn = settingsWrapper.add("iconbutton");
    settingsBtn.size = [SETTINGS_BTN_SIZE, SETTINGS_BTN_SIZE];

    // Gear icon on a 24x24 canvas, as SVG-style path commands with absolute
    // coordinates: M = move to, L = line to, C = cubic bezier to.
    var GEAR_ICON_PATH = [
        ["M", 19.5, 12],
        ["C", 19.5, 11.77, 19.49, 11.55, 19.47, 11.32],
        ["L", 21.33, 9.91],
        ["C", 21.73, 9.61, 21.84, 9.05, 21.59, 8.61],
        ["L", 19.72, 5.38],
        ["C", 19.47, 4.94, 18.93, 4.76, 18.47, 4.96],
        ["L", 16.32, 5.87],
        ["C", 15.95, 5.61, 15.56, 5.38, 15.15, 5.19],
        ["L", 14.86, 2.88],
        ["C", 14.8, 2.38, 14.37, 2, 13.87, 2],
        ["L", 10.13, 2],
        ["C", 9.63, 2, 9.2, 2.38, 9.14, 2.88],
        ["L", 8.85, 5.19],
        ["C", 8.44, 5.38, 8.05, 5.61, 7.68, 5.87],
        ["L", 5.53, 4.96],
        ["C", 5.07, 4.76, 4.53, 4.94, 4.28, 5.38],
        ["L", 2.41, 8.62],
        ["C", 2.16, 9.06, 2.27, 9.61, 2.67, 9.91],
        ["L", 4.53, 11.32],
        ["C", 4.51, 11.55, 4.5, 11.77, 4.5, 12],
        ["C", 4.5, 12.23, 4.51, 12.45, 4.53, 12.68],
        ["L", 2.67, 14.09],
        ["C", 2.27, 14.39, 2.16, 14.95, 2.41, 15.39],
        ["L", 4.28, 18.62],
        ["C", 4.53, 19.06, 5.07, 19.24, 5.53, 19.04],
        ["L", 7.68, 18.13],
        ["C", 8.05, 18.39, 8.44, 18.62, 8.85, 18.81],
        ["L", 9.14, 21.12],
        ["C", 9.2, 21.62, 9.63, 22, 10.13, 22],
        ["L", 13.87, 22],
        ["C", 14.37, 22, 14.8, 21.62, 14.86, 21.12],
        ["L", 15.15, 18.81],
        ["C", 15.56, 18.62, 15.95, 18.39, 16.32, 18.13],
        ["L", 18.47, 19.04],
        ["C", 18.93, 19.24, 19.47, 19.06, 19.72, 18.62],
        ["L", 21.59, 15.39],
        ["C", 21.84, 14.95, 21.73, 14.39, 21.33, 14.09],
        ["L", 19.47, 12.68],
        ["C", 19.49, 12.45, 19.5, 12.23, 19.5, 12],
        ["M", 12.04, 15.5],
        ["C", 10.11, 15.5, 8.54, 13.93, 8.54, 12],
        ["C", 8.54, 10.07, 10.11, 8.5, 12.04, 8.5],
        ["C", 13.97, 8.5, 15.54, 10.07, 15.54, 12],
        ["C", 15.54, 13.93, 13.97, 15.5, 12.04, 15.5]
    ];

    // Adds path commands to the current path of a ScriptUIGraphics object.
    // ScriptUI has no curve primitive, so beziers become short line segments.
    function addIconPath(gfx, commands, scale, offsetX, offsetY) {
        var CURVE_STEPS = 6;
        var currentX = 0;
        var currentY = 0;

        function curveTo(x1, y1, x2, y2, x, y) {
            for (var step = 1; step <= CURVE_STEPS; step++) {
                var t = step / CURVE_STEPS;
                var u = 1 - t;
                gfx.lineTo(
                    u * u * u * currentX + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
                    u * u * u * currentY + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y
                );
            }
        }

        for (var i = 0; i < commands.length; i++) {
            var command = commands[i];
            var coords = [];
            for (var j = 1; j < command.length; j += 2) {
                coords.push(command[j] * scale + offsetX);
                coords.push(command[j + 1] * scale + offsetY);
            }

            if (command[0] === "M") {
                gfx.moveTo(coords[0], coords[1]);
            } else if (command[0] === "L") {
                gfx.lineTo(coords[0], coords[1]);
            } else {
                curveTo(coords[0], coords[1], coords[2], coords[3], coords[4], coords[5]);
            }
            currentX = coords[coords.length - 2];
            currentY = coords[coords.length - 1];
        }
    }

    settingsBtn.onDraw = function(drawState) {
        var gfx = this.graphics;
        var w = this.size[0];
        var h = this.size[1];
        var isHover = drawState && drawState.mouseOver;

        if (isHover) {
            var bgBrush = gfx.newBrush(gfx.BrushType.SOLID_COLOR, [1, 1, 1, 0.20]);
            gfx.newPath();
            gfx.rectPath(0, 0, w, h);
            gfx.fillPath(bgBrush);
        }

        // The gear spans 20 units, centered at (12, 12), and fills half the button.
        var scale = (w * 0.5) / 20;
        var iconBrush = gfx.newBrush(gfx.BrushType.SOLID_COLOR, [1, 1, 1, isHover ? 0.6 : 0.2]);
        gfx.newPath();
        addIconPath(gfx, GEAR_ICON_PATH, scale, w / 2 - 12 * scale, h / 2 - 12 * scale);
        gfx.fillPath(iconBrush);
    };

    settingsBtn.onClick = showSettingsWindow;

    // -------------------------------------------------------------------
    // Hides the floating settings button when the panel is too narrow
    // for it to fit alongside the grid, based on the grid alignment.
    // -------------------------------------------------------------------
    win.onResizing = win.onResize = function() {
        this.layout.resize();

        var w = (this.size && this.size[0] > 0) ? this.size[0] : (this.bounds ? this.bounds.width : 0);
        if (!w) return;

        var gridWidth = currentIconSize * 3 + GRID_SPACING * 2 + PANEL_MARGIN * 2;
        var settingsWidth = PANEL_MARGIN + SETTINGS_BTN_SIZE + SETTINGS_BTN_GAP;

        // A centered grid leaves only half of the free width on each side.
        var isCentered = (GRID_ALIGNMENTS[currentGridAlign] === "center");
        var freeWidth = isCentered ? (w - gridWidth) / 2 : w - gridWidth;
        settingsWrapper.visible = (settingsWidth <= freeWidth);
    };

    // -------------------------------------------------------------------
    // Initial layout pass and display (dockable panel vs. floating window)
    // -------------------------------------------------------------------
    win.layout.layout(true);
    win.onResize();

    if (win instanceof Window) {
        win.center();
        win.show();
    } else {
        win.layout.resize();
    }
})(this);
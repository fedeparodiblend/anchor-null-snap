// Anchor Snap
// One-click anchor point snapping panel for After Effects (9-point grid).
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
// Anchor Snap never connects to the internet unless you check for updates.
(function buildAnchorSnap(thisObj) {
    var scriptversion = "1.0.0";

    // -------------------------------------------------------------------
    // Environment / platform helpers
    // -------------------------------------------------------------------
    var isMac = ($.os.indexOf("Mac") !== -1);
    var modCtrl = isMac ? "Cmd" : "Ctrl";
    var modAlt = isMac ? "Option" : "Alt";

    // -------------------------------------------------------------------
    // Panel / window bootstrap
    // -------------------------------------------------------------------
    var isPanel = (thisObj instanceof Panel);
    var win = isPanel ? thisObj : new Window("palette", "Anchor Snap", undefined, {resizeable: true});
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

    // -------------------------------------------------------------------
    // Persisted preferences (grid icon size, accent color, grid alignment,
    // whether Accurate Alpha Bounds ignore effects)
    // -------------------------------------------------------------------
    var PREF_SECTION = "AnchorSnap_Settings";
    var DEFAULT_SIZE = 24;
    var DEFAULT_COLOR = [0.176, 0.549, 0.922, 1];
    var DEFAULT_GRID_ALIGN = 1;
    var DEFAULT_IGNORE_EFFECTS = true;

    var currentIconSize = DEFAULT_SIZE;
    var currentAccentColor = DEFAULT_COLOR.slice();
    var currentGridAlign = DEFAULT_GRID_ALIGN;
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
    if (app.settings.haveSetting(PREF_SECTION, "GridAlignment")) {
        var savedAlign = parseInt(app.settings.getSetting(PREF_SECTION, "GridAlignment"));
        if (!isNaN(savedAlign)) currentGridAlign = savedAlign;
    }
    if (app.settings.haveSetting(PREF_SECTION, "TrueAlphaIgnoreEffects")) {
        currentIgnoreEffects = app.settings.getSetting(PREF_SECTION, "TrueAlphaIgnoreEffects") === "true";
    }

    function savePreferences() {
        app.settings.saveSetting(PREF_SECTION, "GridSize", currentIconSize.toString());
        app.settings.saveSetting(PREF_SECTION, "AccentColor", rgbToHex(currentAccentColor));
        app.settings.saveSetting(PREF_SECTION, "GridAlignment", currentGridAlign.toString());
        app.settings.saveSetting(PREF_SECTION, "TrueAlphaIgnoreEffects", currentIgnoreEffects.toString());
    }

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
    //   sparse content inside a large area reads as empty. handleAnchorClick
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
        dup.name = "AnchorSnap_TempCalc";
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

    function getBoundingBox(layer, useAlphaBounds, stats, helperShapeProp) {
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

    // -------------------------------------------------------------------
    // Property offset helpers: shift every keyframe (not just the current
    // value) so animated anchor/position properties keep their motion.
    // -------------------------------------------------------------------
    function offsetSingleDimension(prop, deltaVal) {
        if (!prop || deltaVal === 0) return;
        if (prop.numKeys > 0) {
            for (var i = 1; i <= prop.numKeys; i++) {
                prop.setValueAtKey(i, prop.keyValue(i) + deltaVal);
            }
        } else {
            prop.setValue(prop.value + deltaVal);
        }
    }

    function offsetMultiDimension(prop, delta) {
        if (delta[0] === 0 && delta[1] === 0 && (delta.length < 3 || delta[2] === 0)) return;
        var is3DProp = prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL || prop.propertyValueType === PropertyValueType.ThreeD;

        if (prop.numKeys > 0) {
            for (var i = 1; i <= prop.numKeys; i++) {
                var val = prop.keyValue(i);
                var newVal = [val[0] + delta[0], val[1] + delta[1]];
                if (is3DProp && val.length > 2) newVal.push(val[2] + (delta[2] || 0));
                prop.setValueAtKey(i, newVal);
            }
        } else {
            var val = prop.value;
            var newVal = [val[0] + delta[0], val[1] + delta[1]];
            if (is3DProp && val.length > 2) newVal.push(val[2] + (delta[2] || 0));
            prop.setValue(newVal);
        }
    }

    function restoreSelectionState(comp, selectedIndices) {
        try {
            if (app.project.activeItem !== comp) {
                comp.openInViewer();
            }
            for (var i = 1; i <= comp.numLayers; i++) {
                var layer = comp.layer(i);
                var shouldSelect = !!selectedIndices[i];
                if (layer.selected !== shouldSelect) layer.selected = shouldSelect;
            }
        } catch (e) {}
    }

    // -------------------------------------------------------------------
    // NullSnap compatibility: NullSnap nulls expose their anchor as an
    // "Anchor Point" dropdown instead of the anchor property. It lives either
    // in the "Null Snap" pseudo effect (match name starting with
    // "Pseudo/NullSnap") or, on older nulls, in its own "Anchor Point" effect.
    // -------------------------------------------------------------------
    var NULLSNAP_ANCHOR_INDEX = {
        topLeft: 1, topCenter: 2, topRight: 3,
        midLeft: 4, center: 5, midRight: 6,
        bottomLeft: 7, bottomCenter: 8, bottomRight: 9
    };

    function isNullSnapNull(layer) {
        try {
            return !!(layer.comment && layer.comment.indexOf("NullSnap") !== -1);
        } catch (e) {
            return false;
        }
    }

    function getCurrentPositionValue(transformGroup, posProp, is3D, time) {
        if (posProp.dimensionsSeparated) {
            var xp = transformGroup.property("ADBE Position_0").valueAtTime(time, false);
            var yp = transformGroup.property("ADBE Position_1").valueAtTime(time, false);
            var zp = is3D ? transformGroup.property("ADBE Position_2").valueAtTime(time, false) : 0;
            return [xp, yp, zp];
        }
        return posProp.valueAtTime(time, false);
    }

    // Returns false (instead of throwing) when there's no matching effect,
    // so callers can fall back to the normal anchor-math path.
    function trySetNullSnapAnchorDropdown(layer, anchorId, stats) {
        try {
            var idx = NULLSNAP_ANCHOR_INDEX[anchorId];
            if (!idx) return false;

            var effects = layer.property("ADBE Effect Parade");
            if (!effects) return false;

            for (var e = 1; e <= effects.numProperties; e++) {
                var fx = effects.property(e);
                if (fx.matchName.indexOf("Pseudo/NullSnap") === 0) {
                    var pseudoDropdown = fx.property("Anchor Point");
                    if (pseudoDropdown) {
                        pseudoDropdown.setValue(idx);
                        return true;
                    }
                }
                if (fx.name === "Anchor Point") {
                    // if (stats) stats.anchorEffects++; // (disabled) performance report
                    var valueProp = (typeof fx.numProperties === "number") ? fx.property(1) : fx;
                    valueProp.setValue(idx);
                    return true;
                }
            }
        } catch (e) {
            // if (stats) stats.lastError = e.toString(); // (disabled) performance report
        }
        return false;
    }

    // Moves the anchor to [0,0(,0)] while compensating Position via a
    // temporary Point Control's toWorld()/fromWorld() expression, so the
    // layer doesn't visually shift even under parenting/3D.
    function resetAnchorToOrigin(layer, transformGroup, posProp, anchorProp, is3D, oldA, oldP) {
        var newA = is3D ? [0, 0, 0] : [0, 0];
        var tempFx = null;
        var newP;

        try {
            var fxMatchName = is3D ? "ADBE Point3D Control" : "ADBE Point Control";
            tempFx = layer.property("ADBE Effect Parade").addProperty(fxMatchName);
            tempFx.name = "AnchorSnap_TempPos";
            var tempProp = tempFx.property(1);

            tempProp.expression = "var a_new = [" + newA[0] + "," + newA[1] + "," + (newA[2]||0) + "]; try { parent.fromWorld(toWorld(a_new)); } catch(e) { toWorld(a_new); }";
            newP = tempProp.value;
        } catch (errInner) {
            return false;
        } finally {
            try { layer.property("ADBE Effect Parade").property("AnchorSnap_TempPos").remove(); } catch (e) {}
        }

        var deltaA = [
            newA[0] - oldA[0],
            newA[1] - oldA[1],
            (newA.length > 2 ? newA[2] : 0) - (oldA.length > 2 ? oldA[2] : 0)
        ];
        var deltaP = [
            newP[0] - oldP[0],
            newP[1] - oldP[1],
            (newP.length > 2 ? newP[2] : 0) - (oldP.length > 2 ? oldP[2] : 0)
        ];

        offsetMultiDimension(anchorProp, deltaA);

        if (posProp.dimensionsSeparated) {
            offsetSingleDimension(transformGroup.property("ADBE Position_0"), deltaP[0]);
            offsetSingleDimension(transformGroup.property("ADBE Position_1"), deltaP[1]);
            if (is3D) {
                offsetSingleDimension(transformGroup.property("ADBE Position_2"), deltaP[2]);
            }
        } else {
            offsetMultiDimension(posProp, deltaP);
        }

        return true;
    }

    // -------------------------------------------------------------------
    // Main anchor-snap action, triggered by a grid button click.
    // Modifiers: Ctrl/Cmd = alpha bounds, Shift = composition bounds
    // (see helpTip on the grid buttons below). Layers are snapped one by
    // one; a layer that fails is reported without stopping the rest.
    // -------------------------------------------------------------------
    function handleAnchorClick(anchorId) {
        // Performance report is disabled for release. Uncomment this line
        // plus the report block at the end of this function to time runs.
        // var execStartTime = new Date().getTime();
        var debugStats = { nullSnaps: 0, anchorEffects: 0 };

        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            alert("Anchor Snap: select or open a composition first.");
            return;
        }
        if (comp.selectedLayers.length === 0) {
            alert("Anchor Snap: select at least one layer first.");
            return;
        }

        var originalSelectedIndices = {};
        var processingLayers = [];
        for (var si = 0; si < comp.selectedLayers.length; si++) {
            originalSelectedIndices[comp.selectedLayers[si].index] = true;
            processingLayers.push(comp.selectedLayers[si]);
        }

        // Re-applies each child's pre-move world anchor position as a local
        // Position offset, so children stay visually put.
        function fixChildren(children, childrenOldWorld, time) {
            for (var c = 0; c < children.length; c++) {
                var child = children[c];
                var oldWorld = childrenOldWorld[c];

                var tempFx = null;
                var newLocal = null;
                try {
                    tempFx = child.property("ADBE Effect Parade").addProperty(child.threeDLayer ? "ADBE Point3D Control" : "ADBE Point Control");
                    tempFx.name = "AnchorSnap_ChildLocal";
                    tempFx.property(1).expression = "try { parent.fromWorld([" + oldWorld[0] + "," + oldWorld[1] + "," + (oldWorld[2]||0) + "]) } catch(e) { value }";
                    newLocal = tempFx.property(1).value;
                } catch (e) {
                    continue;
                } finally {
                    if (tempFx) { try { tempFx.remove(); } catch (e) {} }
                }

                if (!newLocal) continue;

                var childTransform = child.property("ADBE Transform Group");
                var childPosProp = childTransform.property("ADBE Position");
                var childIs3D = child.threeDLayer;

                var oldLocal = childPosProp.valueAtTime(time, false);
                if (childPosProp.dimensionsSeparated) {
                    oldLocal = [
                        childTransform.property("ADBE Position_0").valueAtTime(time, false),
                        childTransform.property("ADBE Position_1").valueAtTime(time, false),
                        childIs3D ? childTransform.property("ADBE Position_2").valueAtTime(time, false) : 0
                    ];
                }

                var deltaP = [
                    newLocal[0] - oldLocal[0],
                    newLocal[1] - oldLocal[1],
                    (newLocal.length > 2 && oldLocal.length > 2) ? newLocal[2] - oldLocal[2] : 0
                ];

                if (childPosProp.dimensionsSeparated) {
                    offsetSingleDimension(childTransform.property("ADBE Position_0"), deltaP[0]);
                    offsetSingleDimension(childTransform.property("ADBE Position_1"), deltaP[1]);
                    if (childIs3D) offsetSingleDimension(childTransform.property("ADBE Position_2"), deltaP[2]);
                } else {
                    offsetMultiDimension(childPosProp, deltaP);
                }
            }
        }

        function getChildren(layer) {
            var children = [];
            for (var i = 1; i <= comp.numLayers; i++) {
                if (comp.layer(i).parent === layer) children.push(comp.layer(i));
            }
            return children;
        }

        // World position of each child's anchor point, used by fixChildren.
        function getWorldAnchors(children) {
            var result = [];
            for (var c = 0; c < children.length; c++) {
                var child = children[c];
                var tempFx = null;
                var world = [0, 0, 0];
                try {
                    tempFx = child.property("ADBE Effect Parade").addProperty(child.threeDLayer ? "ADBE Point3D Control" : "ADBE Point Control");
                    tempFx.name = "AnchorSnap_ChildWorld";
                    tempFx.property(1).expression = "toWorld(anchorPoint)";
                    world = tempFx.property(1).value;
                } catch (e) {
                } finally {
                    if (tempFx) { try { tempFx.remove(); } catch (e) {} }
                }
                result.push(world);
            }
            return result;
        }

        function getBoundsPoint(bounds, anchorId) {
            var left = bounds.left, top = bounds.top;
            var right = left + bounds.width, bottom = top + bounds.height;
            var cx = left + bounds.width / 2, cy = top + bounds.height / 2;
            switch (anchorId) {
                case "topLeft": return [left, top, 0];
                case "topCenter": return [cx, top, 0];
                case "topRight": return [right, top, 0];
                case "midLeft": return [left, cy, 0];
                case "center": return [cx, cy, 0];
                case "midRight": return [right, cy, 0];
                case "bottomLeft": return [left, bottom, 0];
                case "bottomCenter": return [cx, bottom, 0];
                case "bottomRight": return [right, bottom, 0];
            }
            return [cx, cy, 0];
        }

        function applyPositionDelta(transformGroup, posProp, is3D, deltaP) {
            if (posProp.dimensionsSeparated) {
                offsetSingleDimension(transformGroup.property("ADBE Position_0"), deltaP[0]);
                offsetSingleDimension(transformGroup.property("ADBE Position_1"), deltaP[1]);
                if (is3D) offsetSingleDimension(transformGroup.property("ADBE Position_2"), deltaP[2]);
            } else {
                offsetMultiDimension(posProp, deltaP);
            }
        }

        // Snaps a single layer. Throws on unexpected errors so the caller can
        // report the layer and continue with the rest of the selection.
        function snapLayer(layer) {
            var time = comp.time;
            var is3D = layer.threeDLayer;
            var isNullLayer = isNullSnapNull(layer);

            var transformGroup = layer.property("ADBE Transform Group");
            var posProp = transformGroup.property("ADBE Position");
            var anchorProp = transformGroup.property("ADBE Anchor Point");

            var oldA = anchorProp.valueAtTime(time, false);
            var oldP = getCurrentPositionValue(transformGroup, posProp, is3D, time);

            // Null Snap nulls keep their anchor at the layer origin and show the
            // snapped point through their "Anchor Point" dropdown. Changing the
            // dropdown moves the null's content, so Position is compensated and
            // its children are re-positioned to stay in place. If the dropdown
            // can't be set, the regular path below is used. Shift+Click always
            // uses the regular path, as on any other layer.
            if (isNullLayer && !shiftHeld) {
                // debugStats.nullSnaps++; // (disabled) performance report
                var children = getChildren(layer);
                var childrenOldWorld = getWorldAnchors(children);

                var EPS = 1e-6;
                var isAtOrigin = (Math.abs(oldA[0]) < EPS && Math.abs(oldA[1]) < EPS &&
                                  (!is3D || oldA.length < 3 || Math.abs(oldA[2]) < EPS));
                if (!isAtOrigin) {
                    if (resetAnchorToOrigin(layer, transformGroup, posProp, anchorProp, is3D, oldA, oldP)) {
                        oldA = anchorProp.valueAtTime(time, false);
                        oldP = getCurrentPositionValue(transformGroup, posProp, is3D, time);
                    }
                }

                var nullBounds = getBoundingBox(layer, false, debugStats, helperShapeProp);
                if (nullBounds.valid) {
                    var targetLocal = getBoundsPoint(nullBounds, anchorId);
                    var tempNullFx = null;
                    var preChangeWorldPos;
                    try {
                        tempNullFx = layer.property("ADBE Effect Parade").addProperty(is3D ? "ADBE Point3D Control" : "ADBE Point Control");
                        tempNullFx.name = "AnchorSnap_TempPos";
                        tempNullFx.property(1).expression = "var a_new = [" + targetLocal[0] + "," + targetLocal[1] + "," + (targetLocal[2]||0) + "]; try { parent.fromWorld(toWorld(a_new)); } catch(e) { toWorld(a_new); }";
                        preChangeWorldPos = tempNullFx.property(1).value;
                    } catch (errInner) {
                        preChangeWorldPos = oldP;
                    } finally {
                        try { layer.property("ADBE Effect Parade").property("AnchorSnap_TempPos").remove(); } catch (e) {}
                    }

                    if (trySetNullSnapAnchorDropdown(layer, anchorId, debugStats)) {
                        applyPositionDelta(transformGroup, posProp, is3D, [
                            preChangeWorldPos[0] - oldP[0],
                            preChangeWorldPos[1] - oldP[1],
                            (preChangeWorldPos.length > 2 ? preChangeWorldPos[2] : 0) - (oldP.length > 2 ? oldP[2] : 0)
                        ]);
                        fixChildren(children, childrenOldWorld, time);
                        return;
                    }
                }
            }

            var targetComp = null;
            var targetLayer = null;

            if (shiftHeld) {
                var compW = comp.width, compH = comp.height;
                targetComp = getBoundsPoint({ left: 0, top: 0, width: compW, height: compH }, anchorId);
            } else {
                var useAlpha = ctrlHeld && !isNullLayer;
                var bounds = getBoundingBox(layer, useAlpha, debugStats, helperShapeProp);
                if (!bounds.valid) return;
                if (useAlpha && bounds.alphaEmpty) emptyAlphaLayers.push(layer.name);
                targetLayer = getBoundsPoint(bounds, anchorId);
            }

            // Temporary Point/Point3D Control as an expression sandbox
            // to run fromComp()/toWorld()/fromWorld() without touching
            // the layer permanently; removed in `finally`.
            var tempFx = null;
            var newA, newP;

            try {
                tempFx = layer.property("ADBE Effect Parade").addProperty(is3D ? "ADBE Point3D Control" : "ADBE Point Control");
                tempFx.name = "AnchorSnap_TempPos";
                var tempProp = tempFx.property(1);

                if (shiftHeld) {
                    tempProp.expression = "fromComp([" + targetComp[0] + ", " + targetComp[1] + "]);";
                    newA = tempProp.value;
                } else {
                    newA = targetLayer;
                }

                tempProp.expression = "var a_new = [" + newA[0] + "," + newA[1] + "," + (newA[2]||0) + "]; try { parent.fromWorld(toWorld(a_new)); } catch(e) { toWorld(a_new); }";
                newP = tempProp.value;
            } catch (errInner) {
                return;
            } finally {
                try { layer.property("ADBE Effect Parade").property("AnchorSnap_TempPos").remove(); } catch (e) {}
            }

            // Moving the anchor and compensating Position keeps the layer's
            // layer-to-world mapping unchanged, so its children stay in place.
            offsetMultiDimension(anchorProp, [
                newA[0] - oldA[0],
                newA[1] - oldA[1],
                (newA.length > 2 ? newA[2] : 0) - (oldA.length > 2 ? oldA[2] : 0)
            ]);
            applyPositionDelta(transformGroup, posProp, is3D, [
                newP[0] - oldP[0],
                newP[1] - oldP[1],
                (newP.length > 2 ? newP[2] : 0) - (oldP.length > 2 ? oldP[2] : 0)
            ]);
        }

        var originalBitDepth = null;
        var emptyAlphaLayers = [];
        var failedLayers = [];
        app.beginUndoGroup("Anchor Snap - Move Anchor Point");
        try {
            var shiftHeld = false;
            var ctrlHeld = false;
            try {
                var kb = ScriptUI.environment.keyboardState;
                shiftHeld = kb.shiftKey;
                ctrlHeld = kb.ctrlKey || kb.metaKey;
            } catch (e) {}

            // Alpha-bounds mode needs one shared, disabled, deselected
            // helper shape layer (see getBoundingBox), removed in `finally`.
            // The project runs at 32 bpc while measuring so sampleImage()
            // returns exact averages; the original depth is restored in `finally`.
            var helperLayer = null;
            var helperShapeProp = null;
            if (ctrlHeld) {
                if (app.project.bitsPerChannel !== 32) {
                    originalBitDepth = app.project.bitsPerChannel;
                    app.project.bitsPerChannel = 32;
                }
                try {
                    helperLayer = comp.layers.addShape();
                    helperLayer.name = "Calculating True Alpha";
                    helperLayer.moveToEnd();
                    helperLayer.enabled = false;
                    helperLayer.selected = false; // prevents the path outline from flashing
                    var shapeGroup = helperLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Shape - Group");
                    helperShapeProp = shapeGroup.property("ADBE Vector Shape");
                } catch (e) {
                    helperLayer = null;
                    helperShapeProp = null;
                }
            }

            var progressWin = null;
            var progressBar = null;
            if (ctrlHeld && processingLayers.length >= 10) {
                try {
                    progressWin = new Window("palette", "Anchor Snap", undefined, {closeButton: false});
                    progressWin.add("statictext", undefined, "Calculating True Alpha\u2026");
                    progressBar = progressWin.add("progressbar", undefined, 0, processingLayers.length);
                    progressBar.preferredSize.width = 220;
                    progressWin.center();
                    progressWin.show();
                    progressWin.update();
                } catch (e) {
                    progressWin = null;
                    progressBar = null;
                }
            }

            for (var i = 0; i < processingLayers.length; i++) {
                var layer = processingLayers[i];
                if (progressBar) {
                    progressBar.value = i;
                    progressWin.update();
                }
                // Cameras and lights have no anchor point to snap.
                if (layer instanceof CameraLayer || layer instanceof LightLayer) continue;
                try {
                    snapLayer(layer);
                } catch (layerErr) {
                    failedLayers.push(layer.name + " (" + layerErr.toString() + ")");
                }
            }

        } catch (err) {
            alert("Anchor Snap error: " + err.toString());
        } finally {
            if (progressWin) { try { progressWin.close(); } catch (e) {} }
            if (helperLayer) { try { helperLayer.remove(); } catch (e) {} }
            if (originalBitDepth !== null) { try { app.project.bitsPerChannel = originalBitDepth; } catch (e) {} }
            app.endUndoGroup();
            restoreSelectionState(comp, originalSelectedIndices);
        }

        var notes = [];
        if (emptyAlphaLayers.length) notes.push("No pixels with alpha were detected in: " + emptyAlphaLayers.join(", ") + ".\nTheir layer bounds were used instead.");
        if (failedLayers.length) notes.push("These layers could not be snapped:\n" + failedLayers.join("\n"));
        if (notes.length) alert("Anchor Snap: " + notes.join("\n\n"), "Anchor Snap");

        // Performance report (disabled). Uncomment along with
        // execStartTime above and the stats++ lines to measure runs.
        // var execEndTime = new Date().getTime();
        // var reportMsg = "Execution time: " + (execEndTime - execStartTime) + " ms\n" +
        //                 "NullSnap layers: " + debugStats.nullSnaps;
        // alert(reportMsg);
    }

    // -------------------------------------------------------------------
    // Updates
    // -------------------------------------------------------------------
    // The script only goes online when the user clicks "check for updates" in the
    // About window. It reads version.json from the latest GitHub release and, if there is a newer
    // version and the user accepts, downloads it, checks that it is complete and
    // writes it over this file. Transfers use curl (included in macOS and
    // Windows 10 or later) because ExtendScript's Socket has no HTTPS support.
    var SCRIPT_NAME = "Anchor Snap";
    var SCRIPT_ID = "AnchorSnap"; // Name of the release asset and of the entry in version.json.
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

    // Icon of each grid button: a corner, a "T" or a square. Shapes are lists of
    // [x, y, width, height] rectangles relative to the button's anchor point, in
    // units of a tenth of the center square's side.
    var ANCHOR_ICONS = {
        topLeft: [[-5, -5, 20, 6], [-5, -5, 6, 20]],
        topCenter: [[-14, -5, 28, 6], [-3, -5, 6, 14]],
        topRight: [[-15, -5, 20, 6], [-1, -5, 6, 20]],
        midLeft: [[-5, -14, 6, 28], [-5, -3, 14, 6]],
        center: [[-5, -5, 10, 10]],
        midRight: [[-1, -14, 6, 28], [-9, -3, 14, 6]],
        bottomLeft: [[-5, -1, 20, 6], [-5, -15, 6, 20]],
        bottomCenter: [[-14, -1, 28, 6], [-3, -9, 6, 14]],
        bottomRight: [[-15, -1, 20, 6], [-1, -15, 6, 20]]
    };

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

        var accentBrush = gfx.newBrush(gfx.BrushType.SOLID_COLOR, isPressed ? [0.1, 0.1, 0.1, 1] : currentAccentColor);
        var unit = (inset * 1.25) / 10; // The center square's side is 1.25 insets.
        var rects = ANCHOR_ICONS[this.anchorId];
        gfx.newPath();
        for (var i = 0; i < rects.length; i++) {
            var rect = rects[i];
            gfx.rectPath(point[0] + rect[0] * unit, point[1] + rect[1] * unit, rect[2] * unit, rect[3] * unit);
        }
        gfx.fillPath(accentBrush);
    }

    // -------------------------------------------------------------------
    // Preferences dialog (grid size, accent color, alignment, reset, help)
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
                // Re-assigning the size forces the grid buttons to redraw.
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

        var alphaPanel = prefWin.add("panel", undefined, "True Alpha Mode");
        alphaPanel.orientation = "column";
        alphaPanel.alignChildren = ["left", "top"];
        alphaPanel.margins = 15;
        alphaPanel.spacing = 10;

        var chkIgnoreEffects = alphaPanel.add("checkbox", undefined, "Ignore effects (shadows, glows, blurs\u2026)");
        chkIgnoreEffects.value = currentIgnoreEffects;
        chkIgnoreEffects.helpTip = "Measure Accurate Alpha Bounds without effects such as shadows or glows. Masks always count.";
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
            currentGridAlign = DEFAULT_GRID_ALIGN;
            currentIgnoreEffects = DEFAULT_IGNORE_EFFECTS;

            slider.value = DEFAULT_SIZE;
            sizeText.text = DEFAULT_SIZE + "px";
            hexInput.text = rgbToHex(currentAccentColor).toUpperCase();
            alignDrop.selection = DEFAULT_GRID_ALIGN;
            chkIgnoreEffects.value = DEFAULT_IGNORE_EFFECTS;

            for (var i = 0; i < gridBtns.length; i++) {
                gridBtns[i].size = [DEFAULT_SIZE, DEFAULT_SIZE];
            }

            gridWrapper.alignChildren = [GRID_ALIGNMENTS[DEFAULT_GRID_ALIGN], "top"];
            settingsWrapper.alignment = (DEFAULT_GRID_ALIGN === 2 ? ["left", "top"] : ["right", "top"]);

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

            btn.helpTip = "Click: Simple Layer Bounds\n" +
                          modCtrl + "+Click: Accurate Alpha Bounds\n" +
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
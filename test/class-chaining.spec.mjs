import assert from 'assert';
import { Font, Glyph, Path } from '../src/opentype.mjs';

describe('class-based chaining substitution (GSUB lookup type 6, format 2)', function() {
    const glyphs = ['.notdef', 'a', 'b', 'c', 'a.alt', 'x'].map((name, index) => new Glyph({
        name, index, unicode: name.length === 1 ? name.charCodeAt(0) : undefined, advanceWidth: 400, path: new Path()
    }));
    const coverage = { format: 2, ranges: [{ start: 1, end: 1, index: 0 }] };
    const rule = { backtrack: [1], input: [], lookahead: [2], lookupRecords: [{ sequenceIndex: 0, lookupListIndex: 1 }] };
    const glyphNames = (font, text) => font.stringToGlyphs(text).map((glyph) => glyph.name);
    let font;
    let lookups;

    beforeEach(function() {
        font = new Font({ familyName: 'Class test', styleName: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200, glyphs });
        lookups = [{
            lookupType: 6,
            lookupFlag: 0,
            subtables: [{
                substFormat: 2,
                coverage,
                backtrackClassDef: { format: 2, ranges: [{ start: 5, end: 5, classId: 1 }] },
                inputClassDef: { format: 1, startGlyph: 1, classes: [1] },
                lookaheadClassDef: { format: 1, startGlyph: 2, classes: [2] },
                chainClassSet: [null, [rule]]
            }]
        }, {
            lookupType: 1,
            lookupFlag: 0,
            subtables: [{ substFormat: 1, coverage, deltaGlyphId: 3 }]
        }];
        font.tables.gsub = {
            scripts: [{ tag: 'DFLT', script: { defaultLangSys: { reqFeatureIndex: 0xffff, featureIndexes: [0] }, langSysRecords: [] } }],
            features: [{ tag: 'ccmp', feature: { lookupListIndexes: [0] } }],
            lookups
        };
    });

    it('replaces a glyph only when the surrounding classes match', function() {
        assert.deepStrictEqual(glyphNames(font, 'xab'), ['x', 'a.alt', 'b']);
        assert.deepStrictEqual(glyphNames(font, 'ab'), ['a', 'b']);
        assert.deepStrictEqual(glyphNames(font, 'xac'), ['x', 'a', 'c']);
    });

    it('gives the first matching subtable precedence, including a no-op', function() {
        lookups[0].subtables.unshift({ ...lookups[0].subtables[0], chainClassSet: [null, [{ ...rule, lookupRecords: [] }]] });
        assert.deepStrictEqual(glyphNames(font, 'xab'), ['x', 'a', 'b']);
    });

    it('applies the class rule in an extension lookup and respects its parent flags', function() {
        const extension = lookups[0].subtables[0];
        lookups[0] = { lookupType: 7, lookupFlag: 0, subtables: [{ substFormat: 1, lookupType: 6, extension }] };
        assert.deepStrictEqual(glyphNames(font, 'xab'), ['x', 'a.alt', 'b']);
        lookups[0].lookupFlag = 8;
        assert.throws(() => glyphNames(font, 'xab'), /Unsupported OpenType lookup flags/);
    });

    it('rejects a glyph expansion only when its rule matches', function() {
        lookups[1] = {
            lookupType: 2, lookupFlag: 0, subtables: [{ substFormat: 1, coverage, sequences: [[4, 3]] }]
        };
        assert.deepStrictEqual(glyphNames(font, 'ac'), ['a', 'c']);
        assert.throws(() => glyphNames(font, 'xab'), /Unsupported nested OpenType lookup/);
    });
});

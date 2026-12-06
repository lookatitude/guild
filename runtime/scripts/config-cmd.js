#!/usr/bin/env node
if (require.main === module) { const a = process.argv.slice(2), e = a.indexOf("--"); if ((e < 0 ? a : a.slice(0, e)).some((x) => x === "--help" || x === "-h")) { require("fs").writeSync(1, "usage: node runtime/scripts/config-cmd.js <set|role|show|validate|providers|update-mcp-hashes|reconcile|ui|list|sources> [args] [--cwd <root>]\n"); process.exit(0); } }
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/domains/kernel/module-registry/module-manifest.ts
var OWNED_INVENTORY_CATEGORIES;
var init_module_manifest = __esm({
  "src/domains/kernel/module-registry/module-manifest.ts"() {
    OWNED_INVENTORY_CATEGORIES = Object.freeze([
      "commands",
      "skills",
      "agents",
      "hooks",
      "mcp_servers",
      "scripts"
    ]);
  }
});

// src/domains/kernel/bootstrap/plugin-root.ts
function findPluginRoot(fromDir) {
  let dir = path.resolve(fromDir);
  for (; ; ) {
    if (fs.existsSync(path.join(dir, PLUGIN_ROOT_MARKER))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
var fs, path, PLUGIN_ROOT_MARKER;
var init_plugin_root = __esm({
  "src/domains/kernel/bootstrap/plugin-root.ts"() {
    fs = __toESM(require("node:fs"));
    path = __toESM(require("node:path"));
    PLUGIN_ROOT_MARKER = path.join("runtime", "guild-mcp.js");
  }
});

// scripts/node_modules/js-yaml/lib/common.js
var require_common = __commonJS({
  "scripts/node_modules/js-yaml/lib/common.js"(exports2, module2) {
    "use strict";
    function isNothing(subject) {
      return typeof subject === "undefined" || subject === null;
    }
    function isObject(subject) {
      return typeof subject === "object" && subject !== null;
    }
    function toArray(sequence) {
      if (Array.isArray(sequence)) return sequence;
      else if (isNothing(sequence)) return [];
      return [sequence];
    }
    function extend(target, source) {
      if (source) {
        const sourceKeys = Object.keys(source);
        for (let index = 0, length = sourceKeys.length; index < length; index += 1) {
          const key = sourceKeys[index];
          target[key] = source[key];
        }
      }
      return target;
    }
    function repeat(string, count) {
      let result = "";
      for (let cycle = 0; cycle < count; cycle += 1) {
        result += string;
      }
      return result;
    }
    function isNegativeZero(number) {
      return number === 0 && Number.NEGATIVE_INFINITY === 1 / number;
    }
    module2.exports.isNothing = isNothing;
    module2.exports.isObject = isObject;
    module2.exports.toArray = toArray;
    module2.exports.repeat = repeat;
    module2.exports.isNegativeZero = isNegativeZero;
    module2.exports.extend = extend;
  }
});

// scripts/node_modules/js-yaml/lib/exception.js
var require_exception = __commonJS({
  "scripts/node_modules/js-yaml/lib/exception.js"(exports2, module2) {
    "use strict";
    function formatError(exception, compact) {
      let where = "";
      const message = exception.reason || "(unknown reason)";
      if (!exception.mark) return message;
      if (exception.mark.name) {
        where += 'in "' + exception.mark.name + '" ';
      }
      where += "(" + (exception.mark.line + 1) + ":" + (exception.mark.column + 1) + ")";
      if (!compact && exception.mark.snippet) {
        where += "\n\n" + exception.mark.snippet;
      }
      return message + " " + where;
    }
    function YAMLException(reason, mark) {
      Error.call(this);
      this.name = "YAMLException";
      this.reason = reason;
      this.mark = mark;
      this.message = formatError(this, false);
      if (Error.captureStackTrace) {
        Error.captureStackTrace(this, this.constructor);
      } else {
        this.stack = new Error().stack || "";
      }
    }
    YAMLException.prototype = Object.create(Error.prototype);
    YAMLException.prototype.constructor = YAMLException;
    YAMLException.prototype.toString = function toString(compact) {
      return this.name + ": " + formatError(this, compact);
    };
    module2.exports = YAMLException;
  }
});

// scripts/node_modules/js-yaml/lib/snippet.js
var require_snippet = __commonJS({
  "scripts/node_modules/js-yaml/lib/snippet.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    function getLine(buffer, lineStart, lineEnd, position, maxLineLength) {
      let head = "";
      let tail = "";
      const maxHalfLength = Math.floor(maxLineLength / 2) - 1;
      if (position - lineStart > maxHalfLength) {
        head = " ... ";
        lineStart = position - maxHalfLength + head.length;
      }
      if (lineEnd - position > maxHalfLength) {
        tail = " ...";
        lineEnd = position + maxHalfLength - tail.length;
      }
      return {
        str: head + buffer.slice(lineStart, lineEnd).replace(/\t/g, "\u2192") + tail,
        pos: position - lineStart + head.length
        // relative position
      };
    }
    function padStart(string, max) {
      return common.repeat(" ", max - string.length) + string;
    }
    function makeSnippet(mark, options) {
      options = Object.create(options || null);
      if (!mark.buffer) return null;
      if (!options.maxLength) options.maxLength = 79;
      if (typeof options.indent !== "number") options.indent = 1;
      if (typeof options.linesBefore !== "number") options.linesBefore = 3;
      if (typeof options.linesAfter !== "number") options.linesAfter = 2;
      const re = /\r?\n|\r|\0/g;
      const lineStarts = [0];
      const lineEnds = [];
      let match;
      let foundLineNo = -1;
      while (match = re.exec(mark.buffer)) {
        lineEnds.push(match.index);
        lineStarts.push(match.index + match[0].length);
        if (mark.position <= match.index && foundLineNo < 0) {
          foundLineNo = lineStarts.length - 2;
        }
      }
      if (foundLineNo < 0) foundLineNo = lineStarts.length - 1;
      let result = "";
      const lineNoLength = Math.min(mark.line + options.linesAfter, lineEnds.length).toString().length;
      const maxLineLength = options.maxLength - (options.indent + lineNoLength + 3);
      for (let i = 1; i <= options.linesBefore; i++) {
        if (foundLineNo - i < 0) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts[foundLineNo - i],
          lineEnds[foundLineNo - i],
          mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo - i]),
          maxLineLength
        );
        result = common.repeat(" ", options.indent) + padStart((mark.line - i + 1).toString(), lineNoLength) + " | " + line2.str + "\n" + result;
      }
      const line = getLine(mark.buffer, lineStarts[foundLineNo], lineEnds[foundLineNo], mark.position, maxLineLength);
      result += common.repeat(" ", options.indent) + padStart((mark.line + 1).toString(), lineNoLength) + " | " + line.str + "\n";
      result += common.repeat("-", options.indent + lineNoLength + 3 + line.pos) + "^\n";
      for (let i = 1; i <= options.linesAfter; i++) {
        if (foundLineNo + i >= lineEnds.length) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts[foundLineNo + i],
          lineEnds[foundLineNo + i],
          mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo + i]),
          maxLineLength
        );
        result += common.repeat(" ", options.indent) + padStart((mark.line + i + 1).toString(), lineNoLength) + " | " + line2.str + "\n";
      }
      return result.replace(/\n$/, "");
    }
    module2.exports = makeSnippet;
  }
});

// scripts/node_modules/js-yaml/lib/type.js
var require_type = __commonJS({
  "scripts/node_modules/js-yaml/lib/type.js"(exports2, module2) {
    "use strict";
    var YAMLException = require_exception();
    var TYPE_CONSTRUCTOR_OPTIONS = [
      "kind",
      "multi",
      "resolve",
      "construct",
      "instanceOf",
      "predicate",
      "represent",
      "representName",
      "defaultStyle",
      "styleAliases"
    ];
    var YAML_NODE_KINDS = [
      "scalar",
      "sequence",
      "mapping"
    ];
    function compileStyleAliases(map) {
      const result = {};
      if (map !== null) {
        Object.keys(map).forEach(function(style) {
          map[style].forEach(function(alias) {
            result[String(alias)] = style;
          });
        });
      }
      return result;
    }
    function Type(tag, options) {
      options = options || {};
      Object.keys(options).forEach(function(name) {
        if (TYPE_CONSTRUCTOR_OPTIONS.indexOf(name) === -1) {
          throw new YAMLException('Unknown option "' + name + '" is met in definition of "' + tag + '" YAML type.');
        }
      });
      this.options = options;
      this.tag = tag;
      this.kind = options["kind"] || null;
      this.resolve = options["resolve"] || function() {
        return true;
      };
      this.construct = options["construct"] || function(data) {
        return data;
      };
      this.instanceOf = options["instanceOf"] || null;
      this.predicate = options["predicate"] || null;
      this.represent = options["represent"] || null;
      this.representName = options["representName"] || null;
      this.defaultStyle = options["defaultStyle"] || null;
      this.multi = options["multi"] || false;
      this.styleAliases = compileStyleAliases(options["styleAliases"] || null);
      if (YAML_NODE_KINDS.indexOf(this.kind) === -1) {
        throw new YAMLException('Unknown kind "' + this.kind + '" is specified for "' + tag + '" YAML type.');
      }
    }
    module2.exports = Type;
  }
});

// scripts/node_modules/js-yaml/lib/schema.js
var require_schema = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema.js"(exports2, module2) {
    "use strict";
    var YAMLException = require_exception();
    var Type = require_type();
    function compileList(schema, name) {
      const result = [];
      schema[name].forEach(function(currentType) {
        let newIndex = result.length;
        result.forEach(function(previousType, previousIndex) {
          if (previousType.tag === currentType.tag && previousType.kind === currentType.kind && previousType.multi === currentType.multi) {
            newIndex = previousIndex;
          }
        });
        result[newIndex] = currentType;
      });
      return result;
    }
    function compileMap() {
      const result = {
        scalar: {},
        sequence: {},
        mapping: {},
        fallback: {},
        multi: {
          scalar: [],
          sequence: [],
          mapping: [],
          fallback: []
        }
      };
      function collectType(type) {
        if (type.multi) {
          result.multi[type.kind].push(type);
          result.multi["fallback"].push(type);
        } else {
          result[type.kind][type.tag] = result["fallback"][type.tag] = type;
        }
      }
      for (let index = 0, length = arguments.length; index < length; index += 1) {
        arguments[index].forEach(collectType);
      }
      return result;
    }
    function Schema(definition) {
      return this.extend(definition);
    }
    Schema.prototype.extend = function extend(definition) {
      let implicit = [];
      let explicit = [];
      if (definition instanceof Type) {
        explicit.push(definition);
      } else if (Array.isArray(definition)) {
        explicit = explicit.concat(definition);
      } else if (definition && (Array.isArray(definition.implicit) || Array.isArray(definition.explicit))) {
        if (definition.implicit) implicit = implicit.concat(definition.implicit);
        if (definition.explicit) explicit = explicit.concat(definition.explicit);
      } else {
        throw new YAMLException("Schema.extend argument should be a Type, [ Type ], or a schema definition ({ implicit: [...], explicit: [...] })");
      }
      implicit.forEach(function(type) {
        if (!(type instanceof Type)) {
          throw new YAMLException("Specified list of YAML types (or a single Type object) contains a non-Type object.");
        }
        if (type.loadKind && type.loadKind !== "scalar") {
          throw new YAMLException("There is a non-scalar type in the implicit list of a schema. Implicit resolving of such types is not supported.");
        }
        if (type.multi) {
          throw new YAMLException("There is a multi type in the implicit list of a schema. Multi tags can only be listed as explicit.");
        }
      });
      explicit.forEach(function(type) {
        if (!(type instanceof Type)) {
          throw new YAMLException("Specified list of YAML types (or a single Type object) contains a non-Type object.");
        }
      });
      const result = Object.create(Schema.prototype);
      result.implicit = (this.implicit || []).concat(implicit);
      result.explicit = (this.explicit || []).concat(explicit);
      result.compiledImplicit = compileList(result, "implicit");
      result.compiledExplicit = compileList(result, "explicit");
      result.compiledTypeMap = compileMap(result.compiledImplicit, result.compiledExplicit);
      return result;
    };
    module2.exports = Schema;
  }
});

// scripts/node_modules/js-yaml/lib/type/str.js
var require_str = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/str.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    module2.exports = new Type("tag:yaml.org,2002:str", {
      kind: "scalar",
      construct: function(data) {
        return data !== null ? data : "";
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/seq.js
var require_seq = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/seq.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    module2.exports = new Type("tag:yaml.org,2002:seq", {
      kind: "sequence",
      construct: function(data) {
        return data !== null ? data : [];
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/map.js
var require_map = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/map.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    module2.exports = new Type("tag:yaml.org,2002:map", {
      kind: "mapping",
      construct: function(data) {
        return data !== null ? data : {};
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/failsafe.js
var require_failsafe = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/failsafe.js"(exports2, module2) {
    "use strict";
    var Schema = require_schema();
    module2.exports = new Schema({
      explicit: [
        require_str(),
        require_seq(),
        require_map()
      ]
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/null.js
var require_null = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/null.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    function resolveYamlNull(data) {
      if (data === null) return true;
      const max = data.length;
      return max === 1 && data === "~" || max === 4 && (data === "null" || data === "Null" || data === "NULL");
    }
    function constructYamlNull() {
      return null;
    }
    function isNull(object) {
      return object === null;
    }
    module2.exports = new Type("tag:yaml.org,2002:null", {
      kind: "scalar",
      resolve: resolveYamlNull,
      construct: constructYamlNull,
      predicate: isNull,
      represent: {
        canonical: function() {
          return "~";
        },
        lowercase: function() {
          return "null";
        },
        uppercase: function() {
          return "NULL";
        },
        camelcase: function() {
          return "Null";
        },
        empty: function() {
          return "";
        }
      },
      defaultStyle: "lowercase"
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/bool.js
var require_bool = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/bool.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    function resolveYamlBoolean(data) {
      if (data === null) return false;
      const max = data.length;
      return max === 4 && (data === "true" || data === "True" || data === "TRUE") || max === 5 && (data === "false" || data === "False" || data === "FALSE");
    }
    function constructYamlBoolean(data) {
      return data === "true" || data === "True" || data === "TRUE";
    }
    function isBoolean(object) {
      return Object.prototype.toString.call(object) === "[object Boolean]";
    }
    module2.exports = new Type("tag:yaml.org,2002:bool", {
      kind: "scalar",
      resolve: resolveYamlBoolean,
      construct: constructYamlBoolean,
      predicate: isBoolean,
      represent: {
        lowercase: function(object) {
          return object ? "true" : "false";
        },
        uppercase: function(object) {
          return object ? "TRUE" : "FALSE";
        },
        camelcase: function(object) {
          return object ? "True" : "False";
        }
      },
      defaultStyle: "lowercase"
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/int.js
var require_int = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/int.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var Type = require_type();
    function isHexCode(c) {
      return c >= 48 && c <= 57 || c >= 65 && c <= 70 || c >= 97 && c <= 102;
    }
    function isOctCode(c) {
      return c >= 48 && c <= 55;
    }
    function isDecCode(c) {
      return c >= 48 && c <= 57;
    }
    function resolveYamlInteger(data) {
      if (data === null) return false;
      const max = data.length;
      let index = 0;
      let hasDigits = false;
      if (!max) return false;
      let ch = data[index];
      if (ch === "-" || ch === "+") {
        ch = data[++index];
      }
      if (ch === "0") {
        if (index + 1 === max) return true;
        ch = data[++index];
        if (ch === "b") {
          index++;
          for (; index < max; index++) {
            ch = data[index];
            if (ch !== "0" && ch !== "1") return false;
            hasDigits = true;
          }
          return hasDigits && isFinite(parseYamlInteger(data));
        }
        if (ch === "x") {
          index++;
          for (; index < max; index++) {
            if (!isHexCode(data.charCodeAt(index))) return false;
            hasDigits = true;
          }
          return hasDigits && isFinite(parseYamlInteger(data));
        }
        if (ch === "o") {
          index++;
          for (; index < max; index++) {
            if (!isOctCode(data.charCodeAt(index))) return false;
            hasDigits = true;
          }
          return hasDigits && isFinite(parseYamlInteger(data));
        }
      }
      for (; index < max; index++) {
        if (!isDecCode(data.charCodeAt(index))) {
          return false;
        }
        hasDigits = true;
      }
      if (!hasDigits) return false;
      return isFinite(parseYamlInteger(data));
    }
    function parseYamlInteger(data) {
      let value = data;
      let sign = 1;
      let ch = value[0];
      if (ch === "-" || ch === "+") {
        if (ch === "-") sign = -1;
        value = value.slice(1);
        ch = value[0];
      }
      if (value === "0") return 0;
      if (ch === "0") {
        if (value[1] === "b") return sign * parseInt(value.slice(2), 2);
        if (value[1] === "x") return sign * parseInt(value.slice(2), 16);
        if (value[1] === "o") return sign * parseInt(value.slice(2), 8);
      }
      return sign * parseInt(value, 10);
    }
    function constructYamlInteger(data) {
      return parseYamlInteger(data);
    }
    function isInteger(object) {
      return Object.prototype.toString.call(object) === "[object Number]" && (object % 1 === 0 && !common.isNegativeZero(object));
    }
    module2.exports = new Type("tag:yaml.org,2002:int", {
      kind: "scalar",
      resolve: resolveYamlInteger,
      construct: constructYamlInteger,
      predicate: isInteger,
      represent: {
        binary: function(obj) {
          return obj >= 0 ? "0b" + obj.toString(2) : "-0b" + obj.toString(2).slice(1);
        },
        octal: function(obj) {
          return obj >= 0 ? "0o" + obj.toString(8) : "-0o" + obj.toString(8).slice(1);
        },
        decimal: function(obj) {
          return obj.toString(10);
        },
        hexadecimal: function(obj) {
          return obj >= 0 ? "0x" + obj.toString(16).toUpperCase() : "-0x" + obj.toString(16).toUpperCase().slice(1);
        }
      },
      defaultStyle: "decimal",
      styleAliases: {
        binary: [2, "bin"],
        octal: [8, "oct"],
        decimal: [10, "dec"],
        hexadecimal: [16, "hex"]
      }
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/float.js
var require_float = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/float.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var Type = require_type();
    var YAML_FLOAT_PATTERN = new RegExp(
      // 2.5e4, 2.5 and integers
      "^(?:[-+]?(?:[0-9]+)(?:\\.[0-9]*)?(?:[eE][-+]?[0-9]+)?|\\.[0-9]+(?:[eE][-+]?[0-9]+)?|[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$"
    );
    var YAML_FLOAT_SPECIAL_PATTERN = new RegExp(
      "^(?:[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$"
    );
    function resolveYamlFloat(data) {
      if (data === null) return false;
      if (!YAML_FLOAT_PATTERN.test(data)) {
        return false;
      }
      if (isFinite(parseFloat(data, 10))) {
        return true;
      }
      return YAML_FLOAT_SPECIAL_PATTERN.test(data);
    }
    function constructYamlFloat(data) {
      let value = data.toLowerCase();
      const sign = value[0] === "-" ? -1 : 1;
      if ("+-".indexOf(value[0]) >= 0) {
        value = value.slice(1);
      }
      if (value === ".inf") {
        return sign === 1 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      } else if (value === ".nan") {
        return NaN;
      }
      return sign * parseFloat(value, 10);
    }
    var SCIENTIFIC_WITHOUT_DOT = /^[-+]?[0-9]+e/;
    function representYamlFloat(object, style) {
      if (isNaN(object)) {
        switch (style) {
          case "lowercase":
            return ".nan";
          case "uppercase":
            return ".NAN";
          case "camelcase":
            return ".NaN";
        }
      } else if (Number.POSITIVE_INFINITY === object) {
        switch (style) {
          case "lowercase":
            return ".inf";
          case "uppercase":
            return ".INF";
          case "camelcase":
            return ".Inf";
        }
      } else if (Number.NEGATIVE_INFINITY === object) {
        switch (style) {
          case "lowercase":
            return "-.inf";
          case "uppercase":
            return "-.INF";
          case "camelcase":
            return "-.Inf";
        }
      } else if (common.isNegativeZero(object)) {
        return "-0.0";
      }
      const res = object.toString(10);
      return SCIENTIFIC_WITHOUT_DOT.test(res) ? res.replace("e", ".e") : res;
    }
    function isFloat(object) {
      return Object.prototype.toString.call(object) === "[object Number]" && (object % 1 !== 0 || common.isNegativeZero(object));
    }
    module2.exports = new Type("tag:yaml.org,2002:float", {
      kind: "scalar",
      resolve: resolveYamlFloat,
      construct: constructYamlFloat,
      predicate: isFloat,
      represent: representYamlFloat,
      defaultStyle: "lowercase"
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/json.js
var require_json = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/json.js"(exports2, module2) {
    "use strict";
    module2.exports = require_failsafe().extend({
      implicit: [
        require_null(),
        require_bool(),
        require_int(),
        require_float()
      ]
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/core.js
var require_core = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/core.js"(exports2, module2) {
    "use strict";
    module2.exports = require_json();
  }
});

// scripts/node_modules/js-yaml/lib/type/timestamp.js
var require_timestamp = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/timestamp.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var YAML_DATE_REGEXP = new RegExp(
      "^([0-9][0-9][0-9][0-9])-([0-9][0-9])-([0-9][0-9])$"
    );
    var YAML_TIMESTAMP_REGEXP = new RegExp(
      "^([0-9][0-9][0-9][0-9])-([0-9][0-9]?)-([0-9][0-9]?)(?:[Tt]|[ \\t]+)([0-9][0-9]?):([0-9][0-9]):([0-9][0-9])(?:\\.([0-9]*))?(?:[ \\t]*(Z|([-+])([0-9][0-9]?)(?::([0-9][0-9]))?))?$"
    );
    function resolveYamlTimestamp(data) {
      if (data === null) return false;
      if (YAML_DATE_REGEXP.exec(data) !== null) return true;
      if (YAML_TIMESTAMP_REGEXP.exec(data) !== null) return true;
      return false;
    }
    function constructYamlTimestamp(data) {
      let fraction = 0;
      let delta = null;
      let match = YAML_DATE_REGEXP.exec(data);
      if (match === null) match = YAML_TIMESTAMP_REGEXP.exec(data);
      if (match === null) throw new Error("Date resolve error");
      const year = +match[1];
      const month = +match[2] - 1;
      const day = +match[3];
      if (!match[4]) {
        return new Date(Date.UTC(year, month, day));
      }
      const hour = +match[4];
      const minute = +match[5];
      const second = +match[6];
      if (match[7]) {
        fraction = match[7].slice(0, 3);
        while (fraction.length < 3) {
          fraction += "0";
        }
        fraction = +fraction;
      }
      if (match[9]) {
        const tzHour = +match[10];
        const tzMinute = +(match[11] || 0);
        delta = (tzHour * 60 + tzMinute) * 6e4;
        if (match[9] === "-") delta = -delta;
      }
      const date = new Date(Date.UTC(year, month, day, hour, minute, second, fraction));
      if (delta) date.setTime(date.getTime() - delta);
      return date;
    }
    function representYamlTimestamp(object) {
      return object.toISOString();
    }
    module2.exports = new Type("tag:yaml.org,2002:timestamp", {
      kind: "scalar",
      resolve: resolveYamlTimestamp,
      construct: constructYamlTimestamp,
      instanceOf: Date,
      represent: representYamlTimestamp
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/merge.js
var require_merge = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/merge.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    function resolveYamlMerge(data) {
      return data === "<<" || data === null;
    }
    module2.exports = new Type("tag:yaml.org,2002:merge", {
      kind: "scalar",
      resolve: resolveYamlMerge
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/binary.js
var require_binary = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/binary.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var BASE64_MAP = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=\n\r";
    function resolveYamlBinary(data) {
      if (data === null) return false;
      let bitlen = 0;
      const max = data.length;
      const map = BASE64_MAP;
      for (let idx = 0; idx < max; idx++) {
        const code = map.indexOf(data.charAt(idx));
        if (code > 64) continue;
        if (code < 0) return false;
        bitlen += 6;
      }
      return bitlen % 8 === 0;
    }
    function constructYamlBinary(data) {
      const input = data.replace(/[\r\n=]/g, "");
      const max = input.length;
      const map = BASE64_MAP;
      let bits = 0;
      const result = [];
      for (let idx = 0; idx < max; idx++) {
        if (idx % 4 === 0 && idx) {
          result.push(bits >> 16 & 255);
          result.push(bits >> 8 & 255);
          result.push(bits & 255);
        }
        bits = bits << 6 | map.indexOf(input.charAt(idx));
      }
      const tailbits = max % 4 * 6;
      if (tailbits === 0) {
        result.push(bits >> 16 & 255);
        result.push(bits >> 8 & 255);
        result.push(bits & 255);
      } else if (tailbits === 18) {
        result.push(bits >> 10 & 255);
        result.push(bits >> 2 & 255);
      } else if (tailbits === 12) {
        result.push(bits >> 4 & 255);
      }
      return new Uint8Array(result);
    }
    function representYamlBinary(object) {
      let result = "";
      let bits = 0;
      const max = object.length;
      const map = BASE64_MAP;
      for (let idx = 0; idx < max; idx++) {
        if (idx % 3 === 0 && idx) {
          result += map[bits >> 18 & 63];
          result += map[bits >> 12 & 63];
          result += map[bits >> 6 & 63];
          result += map[bits & 63];
        }
        bits = (bits << 8) + object[idx];
      }
      const tail = max % 3;
      if (tail === 0) {
        result += map[bits >> 18 & 63];
        result += map[bits >> 12 & 63];
        result += map[bits >> 6 & 63];
        result += map[bits & 63];
      } else if (tail === 2) {
        result += map[bits >> 10 & 63];
        result += map[bits >> 4 & 63];
        result += map[bits << 2 & 63];
        result += map[64];
      } else if (tail === 1) {
        result += map[bits >> 2 & 63];
        result += map[bits << 4 & 63];
        result += map[64];
        result += map[64];
      }
      return result;
    }
    function isBinary(obj) {
      return Object.prototype.toString.call(obj) === "[object Uint8Array]";
    }
    module2.exports = new Type("tag:yaml.org,2002:binary", {
      kind: "scalar",
      resolve: resolveYamlBinary,
      construct: constructYamlBinary,
      predicate: isBinary,
      represent: representYamlBinary
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/omap.js
var require_omap = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/omap.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    var _toString = Object.prototype.toString;
    function resolveYamlOmap(data) {
      if (data === null) return true;
      const objectKeys = {};
      const object = data;
      for (let index = 0, length = object.length; index < length; index += 1) {
        const pair = object[index];
        let pairHasKey = false;
        if (_toString.call(pair) !== "[object Object]") return false;
        let pairKey;
        for (pairKey in pair) {
          if (_hasOwnProperty.call(pair, pairKey)) {
            if (!pairHasKey) pairHasKey = true;
            else return false;
          }
        }
        if (!pairHasKey) return false;
        if (_hasOwnProperty.call(objectKeys, pairKey)) return false;
        Object.defineProperty(objectKeys, pairKey, { value: true });
      }
      return true;
    }
    function constructYamlOmap(data) {
      return data !== null ? data : [];
    }
    module2.exports = new Type("tag:yaml.org,2002:omap", {
      kind: "sequence",
      resolve: resolveYamlOmap,
      construct: constructYamlOmap
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/pairs.js
var require_pairs = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/pairs.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var _toString = Object.prototype.toString;
    function resolveYamlPairs(data) {
      if (data === null) return true;
      const object = data;
      const result = new Array(object.length);
      for (let index = 0, length = object.length; index < length; index += 1) {
        const pair = object[index];
        if (_toString.call(pair) !== "[object Object]") return false;
        const keys = Object.keys(pair);
        if (keys.length !== 1) return false;
        result[index] = [keys[0], pair[keys[0]]];
      }
      return true;
    }
    function constructYamlPairs(data) {
      if (data === null) return [];
      const object = data;
      const result = new Array(object.length);
      for (let index = 0, length = object.length; index < length; index += 1) {
        const pair = object[index];
        const keys = Object.keys(pair);
        result[index] = [keys[0], pair[keys[0]]];
      }
      return result;
    }
    module2.exports = new Type("tag:yaml.org,2002:pairs", {
      kind: "sequence",
      resolve: resolveYamlPairs,
      construct: constructYamlPairs
    });
  }
});

// scripts/node_modules/js-yaml/lib/type/set.js
var require_set = __commonJS({
  "scripts/node_modules/js-yaml/lib/type/set.js"(exports2, module2) {
    "use strict";
    var Type = require_type();
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    function resolveYamlSet(data) {
      if (data === null) return true;
      const object = data;
      for (const key in object) {
        if (_hasOwnProperty.call(object, key)) {
          if (object[key] !== null) return false;
        }
      }
      return true;
    }
    function constructYamlSet(data) {
      return data !== null ? data : {};
    }
    module2.exports = new Type("tag:yaml.org,2002:set", {
      kind: "mapping",
      resolve: resolveYamlSet,
      construct: constructYamlSet
    });
  }
});

// scripts/node_modules/js-yaml/lib/schema/default.js
var require_default = __commonJS({
  "scripts/node_modules/js-yaml/lib/schema/default.js"(exports2, module2) {
    "use strict";
    module2.exports = require_core().extend({
      implicit: [
        require_timestamp(),
        require_merge()
      ],
      explicit: [
        require_binary(),
        require_omap(),
        require_pairs(),
        require_set()
      ]
    });
  }
});

// scripts/node_modules/js-yaml/lib/loader.js
var require_loader = __commonJS({
  "scripts/node_modules/js-yaml/lib/loader.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var YAMLException = require_exception();
    var makeSnippet = require_snippet();
    var DEFAULT_SCHEMA = require_default();
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    var CONTEXT_FLOW_IN = 1;
    var CONTEXT_FLOW_OUT = 2;
    var CONTEXT_BLOCK_IN = 3;
    var CONTEXT_BLOCK_OUT = 4;
    var CHOMPING_CLIP = 1;
    var CHOMPING_STRIP = 2;
    var CHOMPING_KEEP = 3;
    var PATTERN_NON_PRINTABLE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x84\x86-\x9F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
    var PATTERN_NON_ASCII_LINE_BREAKS = /[\x85\u2028\u2029]/;
    var PATTERN_FLOW_INDICATORS = /[,\[\]{}]/;
    var PATTERN_TAG_HANDLE = /^(?:!|!!|![0-9A-Za-z-]+!)$/;
    var PATTERN_TAG_URI = /^(?:!|[^,\[\]{}])(?:%[0-9a-f]{2}|[0-9a-z\-#;/?:@&=+$,_.!~*'()\[\]])*$/i;
    function _class(obj) {
      return Object.prototype.toString.call(obj);
    }
    function isEol(c) {
      return c === 10 || c === 13;
    }
    function isWhiteSpace(c) {
      return c === 9 || c === 32;
    }
    function isWsOrEol(c) {
      return c === 9 || c === 32 || c === 10 || c === 13;
    }
    function isFlowIndicator(c) {
      return c === 44 || c === 91 || c === 93 || c === 123 || c === 125;
    }
    function fromHexCode(c) {
      if (c >= 48 && c <= 57) {
        return c - 48;
      }
      const lc = c | 32;
      if (lc >= 97 && lc <= 102) {
        return lc - 97 + 10;
      }
      return -1;
    }
    function escapedHexLen(c) {
      if (c === 120) {
        return 2;
      }
      if (c === 117) {
        return 4;
      }
      if (c === 85) {
        return 8;
      }
      return 0;
    }
    function fromDecimalCode(c) {
      if (c >= 48 && c <= 57) {
        return c - 48;
      }
      return -1;
    }
    function simpleEscapeSequence(c) {
      switch (c) {
        case 48:
          return "\0";
        case 97:
          return "\x07";
        case 98:
          return "\b";
        case 116:
          return "	";
        case 9:
          return "	";
        case 110:
          return "\n";
        case 118:
          return "\v";
        case 102:
          return "\f";
        case 114:
          return "\r";
        case 101:
          return "\x1B";
        case 32:
          return " ";
        case 34:
          return '"';
        case 47:
          return "/";
        case 92:
          return "\\";
        case 78:
          return "\x85";
        case 95:
          return "\xA0";
        case 76:
          return "\u2028";
        case 80:
          return "\u2029";
        default:
          return "";
      }
    }
    function charFromCodepoint(c) {
      if (c <= 65535) {
        return String.fromCharCode(c);
      }
      return String.fromCharCode(
        (c - 65536 >> 10) + 55296,
        (c - 65536 & 1023) + 56320
      );
    }
    function setProperty(object, key, value) {
      if (key === "__proto__") {
        Object.defineProperty(object, key, {
          configurable: true,
          enumerable: true,
          writable: true,
          value
        });
      } else {
        object[key] = value;
      }
    }
    var simpleEscapeCheck = new Array(256);
    var simpleEscapeMap = new Array(256);
    for (let i = 0; i < 256; i++) {
      simpleEscapeCheck[i] = simpleEscapeSequence(i) ? 1 : 0;
      simpleEscapeMap[i] = simpleEscapeSequence(i);
    }
    function State(input, options) {
      this.input = input;
      this.filename = options["filename"] || null;
      this.schema = options["schema"] || DEFAULT_SCHEMA;
      this.onWarning = options["onWarning"] || null;
      this.legacy = options["legacy"] || false;
      this.json = options["json"] || false;
      this.listener = options["listener"] || null;
      this.maxDepth = typeof options["maxDepth"] === "number" ? options["maxDepth"] : 100;
      this.maxTotalMergeKeys = typeof options["maxTotalMergeKeys"] === "number" ? options["maxTotalMergeKeys"] : 1e4;
      this.implicitTypes = this.schema.compiledImplicit;
      this.typeMap = this.schema.compiledTypeMap;
      this.length = input.length;
      this.position = 0;
      this.line = 0;
      this.lineStart = 0;
      this.lineIndent = 0;
      this.depth = 0;
      this.totalMergeKeys = 0;
      this.firstTabInLine = -1;
      this.documents = [];
      this.anchorMapTransactions = [];
    }
    function generateError(state, message) {
      const mark = {
        name: state.filename,
        buffer: state.input.slice(0, -1),
        // omit trailing \0
        position: state.position,
        line: state.line,
        column: state.position - state.lineStart
      };
      mark.snippet = makeSnippet(mark);
      return new YAMLException(message, mark);
    }
    function throwError(state, message) {
      throw generateError(state, message);
    }
    function throwWarning(state, message) {
      if (state.onWarning) {
        state.onWarning.call(null, generateError(state, message));
      }
    }
    function storeAnchor(state, name, value) {
      const transactions = state.anchorMapTransactions;
      if (transactions.length !== 0) {
        const transaction = transactions[transactions.length - 1];
        if (!_hasOwnProperty.call(transaction, name)) {
          transaction[name] = {
            existed: _hasOwnProperty.call(state.anchorMap, name),
            value: state.anchorMap[name]
          };
        }
      }
      state.anchorMap[name] = value;
    }
    function beginAnchorTransaction(state) {
      state.anchorMapTransactions.push(/* @__PURE__ */ Object.create(null));
    }
    function commitAnchorTransaction(state) {
      const transaction = state.anchorMapTransactions.pop();
      const transactions = state.anchorMapTransactions;
      if (transactions.length === 0) return;
      const parent = transactions[transactions.length - 1];
      const names = Object.keys(transaction);
      for (let index = 0, length = names.length; index < length; index += 1) {
        const name = names[index];
        if (!_hasOwnProperty.call(parent, name)) {
          parent[name] = transaction[name];
        }
      }
    }
    function rollbackAnchorTransaction(state) {
      const transaction = state.anchorMapTransactions.pop();
      const names = Object.keys(transaction);
      for (let index = names.length - 1; index >= 0; index -= 1) {
        const entry = transaction[names[index]];
        if (entry.existed) {
          state.anchorMap[names[index]] = entry.value;
        } else {
          delete state.anchorMap[names[index]];
        }
      }
    }
    function snapshotState(state) {
      return {
        position: state.position,
        line: state.line,
        lineStart: state.lineStart,
        lineIndent: state.lineIndent,
        firstTabInLine: state.firstTabInLine,
        tag: state.tag,
        anchor: state.anchor,
        kind: state.kind,
        result: state.result
      };
    }
    function restoreState(state, snapshot) {
      state.position = snapshot.position;
      state.line = snapshot.line;
      state.lineStart = snapshot.lineStart;
      state.lineIndent = snapshot.lineIndent;
      state.firstTabInLine = snapshot.firstTabInLine;
      state.tag = snapshot.tag;
      state.anchor = snapshot.anchor;
      state.kind = snapshot.kind;
      state.result = snapshot.result;
    }
    var directiveHandlers = {
      YAML: function handleYamlDirective(state, name, args) {
        if (state.version !== null) {
          throwError(state, "duplication of %YAML directive");
        }
        if (args.length !== 1) {
          throwError(state, "YAML directive accepts exactly one argument");
        }
        const match = /^([0-9]+)\.([0-9]+)$/.exec(args[0]);
        if (match === null) {
          throwError(state, "ill-formed argument of the YAML directive");
        }
        const major = parseInt(match[1], 10);
        const minor = parseInt(match[2], 10);
        if (major !== 1) {
          throwError(state, "unacceptable YAML version of the document");
        }
        state.version = args[0];
        state.checkLineBreaks = minor < 2;
        if (minor !== 1 && minor !== 2) {
          throwWarning(state, "unsupported YAML version of the document");
        }
      },
      TAG: function handleTagDirective(state, name, args) {
        let prefix;
        if (args.length !== 2) {
          throwError(state, "TAG directive accepts exactly two arguments");
        }
        const handle = args[0];
        prefix = args[1];
        if (!PATTERN_TAG_HANDLE.test(handle)) {
          throwError(state, "ill-formed tag handle (first argument) of the TAG directive");
        }
        if (_hasOwnProperty.call(state.tagMap, handle)) {
          throwError(state, 'there is a previously declared suffix for "' + handle + '" tag handle');
        }
        if (!PATTERN_TAG_URI.test(prefix)) {
          throwError(state, "ill-formed tag prefix (second argument) of the TAG directive");
        }
        try {
          prefix = decodeURIComponent(prefix);
        } catch (err) {
          throwError(state, "tag prefix is malformed: " + prefix);
        }
        state.tagMap[handle] = prefix;
      }
    };
    function captureSegment(state, start, end, checkJson) {
      if (start < end) {
        const _result = state.input.slice(start, end);
        if (checkJson) {
          for (let _position = 0, _length = _result.length; _position < _length; _position += 1) {
            const _character = _result.charCodeAt(_position);
            if (!(_character === 9 || _character >= 32 && _character <= 1114111)) {
              throwError(state, "expected valid JSON character");
            }
          }
        } else if (PATTERN_NON_PRINTABLE.test(_result)) {
          throwError(state, "the stream contains non-printable characters");
        }
        state.result += _result;
      }
    }
    function chargeMergeWork(state) {
      state.totalMergeKeys++;
      if (state.maxTotalMergeKeys !== -1 && state.totalMergeKeys > state.maxTotalMergeKeys) {
        throwError(state, "merge keys exceeded maxTotalMergeKeys (" + state.maxTotalMergeKeys + ")");
      }
    }
    function mergeMappings(state, destination, source, overridableKeys) {
      if (!common.isObject(source)) {
        throwError(state, "cannot merge mappings; the provided source object is unacceptable");
      }
      chargeMergeWork(state);
      const sourceKeys = Object.keys(source);
      for (let index = 0, quantity = sourceKeys.length; index < quantity; index += 1) {
        const key = sourceKeys[index];
        chargeMergeWork(state);
        if (!_hasOwnProperty.call(destination, key)) {
          setProperty(destination, key, source[key]);
          overridableKeys[key] = true;
        }
      }
    }
    function storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, startLine, startLineStart, startPos) {
      if (Array.isArray(keyNode)) {
        keyNode = Array.prototype.slice.call(keyNode);
        for (let index = 0, quantity = keyNode.length; index < quantity; index += 1) {
          if (Array.isArray(keyNode[index])) {
            throwError(state, "nested arrays are not supported inside keys");
          }
          if (typeof keyNode === "object" && _class(keyNode[index]) === "[object Object]") {
            keyNode[index] = "[object Object]";
          }
        }
      }
      if (typeof keyNode === "object" && _class(keyNode) === "[object Object]") {
        keyNode = "[object Object]";
      }
      keyNode = String(keyNode);
      if (_result === null) {
        _result = {};
      }
      if (keyTag === "tag:yaml.org,2002:merge") {
        if (Array.isArray(valueNode)) {
          if (valueNode.length > 100) {
            throwError(state, "abnormal merge sequence size");
          }
          for (let index = 0, quantity = valueNode.length; index < quantity; index += 1) {
            mergeMappings(state, _result, valueNode[index], overridableKeys);
          }
        } else {
          mergeMappings(state, _result, valueNode, overridableKeys);
        }
      } else {
        if (!state.json && !_hasOwnProperty.call(overridableKeys, keyNode) && _hasOwnProperty.call(_result, keyNode)) {
          state.line = startLine || state.line;
          state.lineStart = startLineStart || state.lineStart;
          state.position = startPos || state.position;
          throwError(state, "duplicated mapping key");
        }
        setProperty(_result, keyNode, valueNode);
        delete overridableKeys[keyNode];
      }
      return _result;
    }
    function readLineBreak(state) {
      const ch = state.input.charCodeAt(state.position);
      if (ch === 10) {
        state.position++;
      } else if (ch === 13) {
        state.position++;
        if (state.input.charCodeAt(state.position) === 10) {
          state.position++;
        }
      } else {
        throwError(state, "a line break is expected");
      }
      state.line += 1;
      state.lineStart = state.position;
      state.firstTabInLine = -1;
    }
    function skipSeparationSpace(state, allowComments, checkIndent) {
      let lineBreaks = 0;
      let ch = state.input.charCodeAt(state.position);
      while (ch !== 0) {
        while (isWhiteSpace(ch)) {
          if (ch === 9 && state.firstTabInLine === -1) {
            state.firstTabInLine = state.position;
          }
          ch = state.input.charCodeAt(++state.position);
        }
        if (allowComments && ch === 35) {
          do {
            ch = state.input.charCodeAt(++state.position);
          } while (ch !== 10 && ch !== 13 && ch !== 0);
        }
        if (isEol(ch)) {
          readLineBreak(state);
          ch = state.input.charCodeAt(state.position);
          lineBreaks++;
          state.lineIndent = 0;
          while (ch === 32) {
            state.lineIndent++;
            ch = state.input.charCodeAt(++state.position);
          }
        } else {
          break;
        }
      }
      if (checkIndent !== -1 && lineBreaks !== 0 && state.lineIndent < checkIndent) {
        throwWarning(state, "deficient indentation");
      }
      return lineBreaks;
    }
    function testDocumentSeparator(state) {
      let _position = state.position;
      let ch = state.input.charCodeAt(_position);
      if ((ch === 45 || ch === 46) && ch === state.input.charCodeAt(_position + 1) && ch === state.input.charCodeAt(_position + 2)) {
        _position += 3;
        ch = state.input.charCodeAt(_position);
        if (ch === 0 || isWsOrEol(ch)) {
          return true;
        }
      }
      return false;
    }
    function writeFoldedLines(state, count) {
      if (count === 1) {
        state.result += " ";
      } else if (count > 1) {
        state.result += common.repeat("\n", count - 1);
      }
    }
    function readPlainScalar(state, nodeIndent, withinFlowCollection) {
      let captureStart;
      let captureEnd;
      let hasPendingContent;
      let _line;
      let _lineStart;
      let _lineIndent;
      const _kind = state.kind;
      const _result = state.result;
      let ch = state.input.charCodeAt(state.position);
      if (isWsOrEol(ch) || isFlowIndicator(ch) || ch === 35 || ch === 38 || ch === 42 || ch === 33 || ch === 124 || ch === 62 || ch === 39 || ch === 34 || ch === 37 || ch === 64 || ch === 96) {
        return false;
      }
      if (ch === 63 || ch === 45) {
        const following = state.input.charCodeAt(state.position + 1);
        if (isWsOrEol(following) || withinFlowCollection && isFlowIndicator(following)) {
          return false;
        }
      }
      state.kind = "scalar";
      state.result = "";
      captureStart = captureEnd = state.position;
      hasPendingContent = false;
      while (ch !== 0) {
        if (ch === 58) {
          const following = state.input.charCodeAt(state.position + 1);
          if (isWsOrEol(following) || withinFlowCollection && isFlowIndicator(following)) {
            break;
          }
        } else if (ch === 35) {
          const preceding = state.input.charCodeAt(state.position - 1);
          if (isWsOrEol(preceding)) {
            break;
          }
        } else if (state.position === state.lineStart && testDocumentSeparator(state) || withinFlowCollection && isFlowIndicator(ch)) {
          break;
        } else if (isEol(ch)) {
          _line = state.line;
          _lineStart = state.lineStart;
          _lineIndent = state.lineIndent;
          skipSeparationSpace(state, false, -1);
          if (state.lineIndent >= nodeIndent) {
            hasPendingContent = true;
            ch = state.input.charCodeAt(state.position);
            continue;
          } else {
            state.position = captureEnd;
            state.line = _line;
            state.lineStart = _lineStart;
            state.lineIndent = _lineIndent;
            break;
          }
        }
        if (hasPendingContent) {
          captureSegment(state, captureStart, captureEnd, false);
          writeFoldedLines(state, state.line - _line);
          captureStart = captureEnd = state.position;
          hasPendingContent = false;
        }
        if (!isWhiteSpace(ch)) {
          captureEnd = state.position + 1;
        }
        ch = state.input.charCodeAt(++state.position);
      }
      captureSegment(state, captureStart, captureEnd, false);
      if (state.result) {
        return true;
      }
      state.kind = _kind;
      state.result = _result;
      return false;
    }
    function readSingleQuotedScalar(state, nodeIndent) {
      let captureStart;
      let captureEnd;
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 39) {
        return false;
      }
      state.kind = "scalar";
      state.result = "";
      state.position++;
      captureStart = captureEnd = state.position;
      while ((ch = state.input.charCodeAt(state.position)) !== 0) {
        if (ch === 39) {
          captureSegment(state, captureStart, state.position, true);
          ch = state.input.charCodeAt(++state.position);
          if (ch === 39) {
            captureStart = state.position;
            state.position++;
            captureEnd = state.position;
          } else {
            return true;
          }
        } else if (isEol(ch)) {
          captureSegment(state, captureStart, captureEnd, true);
          writeFoldedLines(state, skipSeparationSpace(state, false, nodeIndent));
          captureStart = captureEnd = state.position;
        } else if (state.position === state.lineStart && testDocumentSeparator(state)) {
          throwError(state, "unexpected end of the document within a single quoted scalar");
        } else {
          state.position++;
          if (!isWhiteSpace(ch)) {
            captureEnd = state.position;
          }
        }
      }
      throwError(state, "unexpected end of the stream within a single quoted scalar");
    }
    function readDoubleQuotedScalar(state, nodeIndent) {
      let captureStart;
      let captureEnd;
      let tmp;
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 34) {
        return false;
      }
      state.kind = "scalar";
      state.result = "";
      state.position++;
      captureStart = captureEnd = state.position;
      while ((ch = state.input.charCodeAt(state.position)) !== 0) {
        if (ch === 34) {
          captureSegment(state, captureStart, state.position, true);
          state.position++;
          return true;
        } else if (ch === 92) {
          captureSegment(state, captureStart, state.position, true);
          ch = state.input.charCodeAt(++state.position);
          if (isEol(ch)) {
            skipSeparationSpace(state, false, nodeIndent);
          } else if (ch < 256 && simpleEscapeCheck[ch]) {
            state.result += simpleEscapeMap[ch];
            state.position++;
          } else if ((tmp = escapedHexLen(ch)) > 0) {
            let hexLength = tmp;
            let hexResult = 0;
            for (; hexLength > 0; hexLength--) {
              ch = state.input.charCodeAt(++state.position);
              if ((tmp = fromHexCode(ch)) >= 0) {
                hexResult = (hexResult << 4) + tmp;
              } else {
                throwError(state, "expected hexadecimal character");
              }
            }
            state.result += charFromCodepoint(hexResult);
            state.position++;
          } else {
            throwError(state, "unknown escape sequence");
          }
          captureStart = captureEnd = state.position;
        } else if (isEol(ch)) {
          captureSegment(state, captureStart, captureEnd, true);
          writeFoldedLines(state, skipSeparationSpace(state, false, nodeIndent));
          captureStart = captureEnd = state.position;
        } else if (state.position === state.lineStart && testDocumentSeparator(state)) {
          throwError(state, "unexpected end of the document within a double quoted scalar");
        } else {
          state.position++;
          if (!isWhiteSpace(ch)) {
            captureEnd = state.position;
          }
        }
      }
      throwError(state, "unexpected end of the stream within a double quoted scalar");
    }
    function readFlowCollection(state, nodeIndent) {
      let readNext = true;
      let _line;
      let _lineStart;
      let _pos;
      const _tag = state.tag;
      let _result;
      const _anchor = state.anchor;
      let terminator;
      let isPair;
      let isExplicitPair;
      let isMapping;
      const overridableKeys = /* @__PURE__ */ Object.create(null);
      let keyNode;
      let keyTag;
      let valueNode;
      let ch = state.input.charCodeAt(state.position);
      if (ch === 91) {
        terminator = 93;
        isMapping = false;
        _result = [];
      } else if (ch === 123) {
        terminator = 125;
        isMapping = true;
        _result = {};
      } else {
        return false;
      }
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, _result);
      }
      ch = state.input.charCodeAt(++state.position);
      while (ch !== 0) {
        skipSeparationSpace(state, true, nodeIndent);
        ch = state.input.charCodeAt(state.position);
        if (ch === terminator) {
          state.position++;
          state.tag = _tag;
          state.anchor = _anchor;
          state.kind = isMapping ? "mapping" : "sequence";
          state.result = _result;
          return true;
        } else if (!readNext) {
          throwError(state, "missed comma between flow collection entries");
        } else if (ch === 44) {
          throwError(state, "expected the node content, but found ','");
        }
        keyTag = keyNode = valueNode = null;
        isPair = isExplicitPair = false;
        if (ch === 63) {
          const following = state.input.charCodeAt(state.position + 1);
          if (isWsOrEol(following)) {
            isPair = isExplicitPair = true;
            state.position++;
            skipSeparationSpace(state, true, nodeIndent);
          }
        }
        _line = state.line;
        _lineStart = state.lineStart;
        _pos = state.position;
        composeNode(state, nodeIndent, CONTEXT_FLOW_IN, false, true);
        keyTag = state.tag;
        keyNode = state.result;
        skipSeparationSpace(state, true, nodeIndent);
        ch = state.input.charCodeAt(state.position);
        if ((isExplicitPair || state.line === _line) && ch === 58) {
          isPair = true;
          ch = state.input.charCodeAt(++state.position);
          skipSeparationSpace(state, true, nodeIndent);
          composeNode(state, nodeIndent, CONTEXT_FLOW_IN, false, true);
          valueNode = state.result;
        }
        if (isMapping) {
          storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, _line, _lineStart, _pos);
        } else if (isPair) {
          _result.push(storeMappingPair(state, null, overridableKeys, keyTag, keyNode, valueNode, _line, _lineStart, _pos));
        } else {
          _result.push(keyNode);
        }
        skipSeparationSpace(state, true, nodeIndent);
        ch = state.input.charCodeAt(state.position);
        if (ch === 44) {
          readNext = true;
          ch = state.input.charCodeAt(++state.position);
        } else {
          readNext = false;
        }
      }
      throwError(state, "unexpected end of the stream within a flow collection");
    }
    function readBlockScalar(state, nodeIndent) {
      let folding;
      let chomping = CHOMPING_CLIP;
      let didReadContent = false;
      let detectedIndent = false;
      let textIndent = nodeIndent;
      let emptyLines = 0;
      let atMoreIndented = false;
      let tmp;
      let ch = state.input.charCodeAt(state.position);
      if (ch === 124) {
        folding = false;
      } else if (ch === 62) {
        folding = true;
      } else {
        return false;
      }
      state.kind = "scalar";
      state.result = "";
      while (ch !== 0) {
        ch = state.input.charCodeAt(++state.position);
        if (ch === 43 || ch === 45) {
          if (CHOMPING_CLIP === chomping) {
            chomping = ch === 43 ? CHOMPING_KEEP : CHOMPING_STRIP;
          } else {
            throwError(state, "repeat of a chomping mode identifier");
          }
        } else if ((tmp = fromDecimalCode(ch)) >= 0) {
          if (tmp === 0) {
            throwError(state, "bad explicit indentation width of a block scalar; it cannot be less than one");
          } else if (!detectedIndent) {
            textIndent = nodeIndent + tmp - 1;
            detectedIndent = true;
          } else {
            throwError(state, "repeat of an indentation width identifier");
          }
        } else {
          break;
        }
      }
      if (isWhiteSpace(ch)) {
        do {
          ch = state.input.charCodeAt(++state.position);
        } while (isWhiteSpace(ch));
        if (ch === 35) {
          do {
            ch = state.input.charCodeAt(++state.position);
          } while (!isEol(ch) && ch !== 0);
        }
      }
      while (ch !== 0) {
        readLineBreak(state);
        state.lineIndent = 0;
        ch = state.input.charCodeAt(state.position);
        while ((!detectedIndent || state.lineIndent < textIndent) && ch === 32) {
          state.lineIndent++;
          ch = state.input.charCodeAt(++state.position);
        }
        if (!detectedIndent && state.lineIndent > textIndent) {
          textIndent = state.lineIndent;
        }
        if (isEol(ch)) {
          emptyLines++;
          continue;
        }
        if (!detectedIndent && textIndent === 0) {
          throwError(state, "missing indentation for block scalar");
        }
        if (state.lineIndent < textIndent) {
          if (chomping === CHOMPING_KEEP) {
            state.result += common.repeat("\n", didReadContent ? 1 + emptyLines : emptyLines);
          } else if (chomping === CHOMPING_CLIP) {
            if (didReadContent) {
              state.result += "\n";
            }
          }
          break;
        }
        if (folding) {
          if (isWhiteSpace(ch)) {
            atMoreIndented = true;
            state.result += common.repeat("\n", didReadContent ? 1 + emptyLines : emptyLines);
          } else if (atMoreIndented) {
            atMoreIndented = false;
            state.result += common.repeat("\n", emptyLines + 1);
          } else if (emptyLines === 0) {
            if (didReadContent) {
              state.result += " ";
            }
          } else {
            state.result += common.repeat("\n", emptyLines);
          }
        } else {
          state.result += common.repeat("\n", didReadContent ? 1 + emptyLines : emptyLines);
        }
        didReadContent = true;
        detectedIndent = true;
        emptyLines = 0;
        const captureStart = state.position;
        while (!isEol(ch) && ch !== 0) {
          ch = state.input.charCodeAt(++state.position);
        }
        captureSegment(state, captureStart, state.position, false);
      }
      return true;
    }
    function readBlockSequence(state, nodeIndent) {
      const _tag = state.tag;
      const _anchor = state.anchor;
      const _result = [];
      let detected = false;
      if (state.firstTabInLine !== -1) return false;
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, _result);
      }
      let ch = state.input.charCodeAt(state.position);
      while (ch !== 0) {
        if (state.firstTabInLine !== -1) {
          state.position = state.firstTabInLine;
          throwError(state, "tab characters must not be used in indentation");
        }
        if (ch !== 45) {
          break;
        }
        const following = state.input.charCodeAt(state.position + 1);
        if (!isWsOrEol(following)) {
          break;
        }
        detected = true;
        state.position++;
        if (skipSeparationSpace(state, true, -1)) {
          if (state.lineIndent <= nodeIndent) {
            _result.push(null);
            ch = state.input.charCodeAt(state.position);
            continue;
          }
        }
        const _line = state.line;
        composeNode(state, nodeIndent, CONTEXT_BLOCK_IN, false, true);
        _result.push(state.result);
        skipSeparationSpace(state, true, -1);
        ch = state.input.charCodeAt(state.position);
        if ((state.line === _line || state.lineIndent > nodeIndent) && ch !== 0) {
          throwError(state, "bad indentation of a sequence entry");
        } else if (state.lineIndent < nodeIndent) {
          break;
        }
      }
      if (detected) {
        state.tag = _tag;
        state.anchor = _anchor;
        state.kind = "sequence";
        state.result = _result;
        return true;
      }
      return false;
    }
    function readBlockMapping(state, nodeIndent, flowIndent) {
      let allowCompact;
      let _keyLine;
      let _keyLineStart;
      let _keyPos;
      const _tag = state.tag;
      const _anchor = state.anchor;
      const _result = {};
      const overridableKeys = /* @__PURE__ */ Object.create(null);
      let keyTag = null;
      let keyNode = null;
      let valueNode = null;
      let atExplicitKey = false;
      let detected = false;
      if (state.firstTabInLine !== -1) return false;
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, _result);
      }
      let ch = state.input.charCodeAt(state.position);
      while (ch !== 0) {
        if (!atExplicitKey && state.firstTabInLine !== -1) {
          state.position = state.firstTabInLine;
          throwError(state, "tab characters must not be used in indentation");
        }
        const following = state.input.charCodeAt(state.position + 1);
        const _line = state.line;
        if ((ch === 63 || ch === 58) && isWsOrEol(following)) {
          if (ch === 63) {
            if (atExplicitKey) {
              storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
              keyTag = keyNode = valueNode = null;
            }
            detected = true;
            atExplicitKey = true;
            allowCompact = true;
          } else if (atExplicitKey) {
            atExplicitKey = false;
            allowCompact = true;
          } else {
            throwError(state, "incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line");
          }
          state.position += 1;
          ch = following;
        } else {
          _keyLine = state.line;
          _keyLineStart = state.lineStart;
          _keyPos = state.position;
          if (!composeNode(state, flowIndent, CONTEXT_FLOW_OUT, false, true)) {
            break;
          }
          if (state.line === _line) {
            ch = state.input.charCodeAt(state.position);
            while (isWhiteSpace(ch)) {
              ch = state.input.charCodeAt(++state.position);
            }
            if (ch === 58) {
              ch = state.input.charCodeAt(++state.position);
              if (!isWsOrEol(ch)) {
                throwError(state, "a whitespace character is expected after the key-value separator within a block mapping");
              }
              if (atExplicitKey) {
                storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
                keyTag = keyNode = valueNode = null;
              }
              detected = true;
              atExplicitKey = false;
              allowCompact = false;
              keyTag = state.tag;
              keyNode = state.result;
            } else if (detected) {
              throwError(state, "can not read an implicit mapping pair; a colon is missed");
            } else {
              state.tag = _tag;
              state.anchor = _anchor;
              return true;
            }
          } else if (detected) {
            throwError(state, "can not read a block mapping entry; a multiline key may not be an implicit key");
          } else {
            state.tag = _tag;
            state.anchor = _anchor;
            return true;
          }
        }
        if (state.line === _line || state.lineIndent > nodeIndent) {
          if (atExplicitKey) {
            _keyLine = state.line;
            _keyLineStart = state.lineStart;
            _keyPos = state.position;
          }
          if (composeNode(state, nodeIndent, CONTEXT_BLOCK_OUT, true, allowCompact)) {
            if (atExplicitKey) {
              keyNode = state.result;
            } else {
              valueNode = state.result;
            }
          }
          if (!atExplicitKey) {
            storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, _keyLine, _keyLineStart, _keyPos);
            keyTag = keyNode = valueNode = null;
          }
          skipSeparationSpace(state, true, -1);
          ch = state.input.charCodeAt(state.position);
        }
        if ((state.line === _line || state.lineIndent > nodeIndent) && ch !== 0) {
          throwError(state, "bad indentation of a mapping entry");
        } else if (state.lineIndent < nodeIndent) {
          break;
        }
      }
      if (atExplicitKey) {
        storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
      }
      if (detected) {
        state.tag = _tag;
        state.anchor = _anchor;
        state.kind = "mapping";
        state.result = _result;
      }
      return detected;
    }
    function readTagProperty(state) {
      let isVerbatim = false;
      let isNamed = false;
      let tagHandle;
      let tagName;
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 33) return false;
      if (state.tag !== null) {
        throwError(state, "duplication of a tag property");
      }
      ch = state.input.charCodeAt(++state.position);
      if (ch === 60) {
        isVerbatim = true;
        ch = state.input.charCodeAt(++state.position);
      } else if (ch === 33) {
        isNamed = true;
        tagHandle = "!!";
        ch = state.input.charCodeAt(++state.position);
      } else {
        tagHandle = "!";
      }
      let _position = state.position;
      if (isVerbatim) {
        do {
          ch = state.input.charCodeAt(++state.position);
        } while (ch !== 0 && ch !== 62);
        if (state.position < state.length) {
          tagName = state.input.slice(_position, state.position);
          ch = state.input.charCodeAt(++state.position);
        } else {
          throwError(state, "unexpected end of the stream within a verbatim tag");
        }
      } else {
        while (ch !== 0 && !isWsOrEol(ch)) {
          if (ch === 33) {
            if (!isNamed) {
              tagHandle = state.input.slice(_position - 1, state.position + 1);
              if (!PATTERN_TAG_HANDLE.test(tagHandle)) {
                throwError(state, "named tag handle cannot contain such characters");
              }
              isNamed = true;
              _position = state.position + 1;
            } else {
              throwError(state, "tag suffix cannot contain exclamation marks");
            }
          }
          ch = state.input.charCodeAt(++state.position);
        }
        tagName = state.input.slice(_position, state.position);
        if (PATTERN_FLOW_INDICATORS.test(tagName)) {
          throwError(state, "tag suffix cannot contain flow indicator characters");
        }
      }
      if (tagName && !PATTERN_TAG_URI.test(tagName)) {
        throwError(state, "tag name cannot contain such characters: " + tagName);
      }
      try {
        tagName = decodeURIComponent(tagName);
      } catch (err) {
        throwError(state, "tag name is malformed: " + tagName);
      }
      if (isVerbatim) {
        state.tag = tagName;
      } else if (_hasOwnProperty.call(state.tagMap, tagHandle)) {
        state.tag = state.tagMap[tagHandle] + tagName;
      } else if (tagHandle === "!") {
        state.tag = "!" + tagName;
      } else if (tagHandle === "!!") {
        state.tag = "tag:yaml.org,2002:" + tagName;
      } else {
        throwError(state, 'undeclared tag handle "' + tagHandle + '"');
      }
      return true;
    }
    function readAnchorProperty(state) {
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 38) return false;
      if (state.anchor !== null) {
        throwError(state, "duplication of an anchor property");
      }
      ch = state.input.charCodeAt(++state.position);
      const _position = state.position;
      while (ch !== 0 && !isWsOrEol(ch) && !isFlowIndicator(ch)) {
        ch = state.input.charCodeAt(++state.position);
      }
      if (state.position === _position) {
        throwError(state, "name of an anchor node must contain at least one character");
      }
      state.anchor = state.input.slice(_position, state.position);
      return true;
    }
    function readAlias(state) {
      let ch = state.input.charCodeAt(state.position);
      if (ch !== 42) return false;
      ch = state.input.charCodeAt(++state.position);
      const _position = state.position;
      while (ch !== 0 && !isWsOrEol(ch) && !isFlowIndicator(ch)) {
        ch = state.input.charCodeAt(++state.position);
      }
      if (state.position === _position) {
        throwError(state, "name of an alias node must contain at least one character");
      }
      const alias = state.input.slice(_position, state.position);
      if (!_hasOwnProperty.call(state.anchorMap, alias)) {
        throwError(state, 'unidentified alias "' + alias + '"');
      }
      state.result = state.anchorMap[alias];
      skipSeparationSpace(state, true, -1);
      return true;
    }
    function tryReadBlockMappingFromProperty(state, propertyStart, nodeIndent, flowIndent) {
      const fallbackState = snapshotState(state);
      beginAnchorTransaction(state);
      restoreState(state, propertyStart);
      state.tag = null;
      state.anchor = null;
      state.kind = null;
      state.result = null;
      if (readBlockMapping(state, nodeIndent, flowIndent) && state.kind === "mapping") {
        commitAnchorTransaction(state);
        return true;
      }
      rollbackAnchorTransaction(state);
      restoreState(state, fallbackState);
      return false;
    }
    function composeNode(state, parentIndent, nodeContext, allowToSeek, allowCompact) {
      let allowBlockScalars;
      let allowBlockCollections;
      let indentStatus = 1;
      let atNewLine = false;
      let hasContent = false;
      let propertyStart = null;
      let type;
      let flowIndent;
      let blockIndent;
      if (state.depth >= state.maxDepth) {
        throwError(state, "nesting exceeded maxDepth (" + state.maxDepth + ")");
      }
      state.depth += 1;
      if (state.listener !== null) {
        state.listener("open", state);
      }
      state.tag = null;
      state.anchor = null;
      state.kind = null;
      state.result = null;
      const allowBlockStyles = allowBlockScalars = allowBlockCollections = CONTEXT_BLOCK_OUT === nodeContext || CONTEXT_BLOCK_IN === nodeContext;
      if (allowToSeek) {
        if (skipSeparationSpace(state, true, -1)) {
          atNewLine = true;
          if (state.lineIndent > parentIndent) {
            indentStatus = 1;
          } else if (state.lineIndent === parentIndent) {
            indentStatus = 0;
          } else if (state.lineIndent < parentIndent) {
            indentStatus = -1;
          }
        }
      }
      if (indentStatus === 1) {
        while (true) {
          const ch = state.input.charCodeAt(state.position);
          const propertyState = snapshotState(state);
          if (atNewLine && (ch === 33 && state.tag !== null || ch === 38 && state.anchor !== null)) {
            break;
          }
          if (!readTagProperty(state) && !readAnchorProperty(state)) {
            break;
          }
          if (propertyStart === null) {
            propertyStart = propertyState;
          }
          if (skipSeparationSpace(state, true, -1)) {
            atNewLine = true;
            allowBlockCollections = allowBlockStyles;
            if (state.lineIndent > parentIndent) {
              indentStatus = 1;
            } else if (state.lineIndent === parentIndent) {
              indentStatus = 0;
            } else if (state.lineIndent < parentIndent) {
              indentStatus = -1;
            }
          } else {
            allowBlockCollections = false;
          }
        }
      }
      if (allowBlockCollections) {
        allowBlockCollections = atNewLine || allowCompact;
      }
      if (indentStatus === 1 || CONTEXT_BLOCK_OUT === nodeContext) {
        if (CONTEXT_FLOW_IN === nodeContext || CONTEXT_FLOW_OUT === nodeContext) {
          flowIndent = parentIndent;
        } else {
          flowIndent = parentIndent + 1;
        }
        blockIndent = state.position - state.lineStart;
        if (indentStatus === 1) {
          if (allowBlockCollections && (readBlockSequence(state, blockIndent) || readBlockMapping(state, blockIndent, flowIndent)) || readFlowCollection(state, flowIndent)) {
            hasContent = true;
          } else {
            const ch = state.input.charCodeAt(state.position);
            if (propertyStart !== null && allowBlockStyles && !allowBlockCollections && ch !== 124 && ch !== 62 && tryReadBlockMappingFromProperty(
              state,
              propertyStart,
              propertyStart.position - propertyStart.lineStart,
              flowIndent
            )) {
              hasContent = true;
            } else if (allowBlockScalars && readBlockScalar(state, flowIndent) || readSingleQuotedScalar(state, flowIndent) || readDoubleQuotedScalar(state, flowIndent)) {
              hasContent = true;
            } else if (readAlias(state)) {
              hasContent = true;
              if (state.tag !== null || state.anchor !== null) {
                throwError(state, "alias node should not have any properties");
              }
            } else if (readPlainScalar(state, flowIndent, CONTEXT_FLOW_IN === nodeContext)) {
              hasContent = true;
              if (state.tag === null) {
                state.tag = "?";
              }
            }
            if (state.anchor !== null) {
              storeAnchor(state, state.anchor, state.result);
            }
          }
        } else if (indentStatus === 0) {
          hasContent = allowBlockCollections && readBlockSequence(state, blockIndent);
        }
      }
      if (state.tag === null) {
        if (state.anchor !== null) {
          storeAnchor(state, state.anchor, state.result);
        }
      } else if (state.tag === "?") {
        if (state.result !== null && state.kind !== "scalar") {
          throwError(state, 'unacceptable node kind for !<?> tag; it should be "scalar", not "' + state.kind + '"');
        }
        for (let typeIndex = 0, typeQuantity = state.implicitTypes.length; typeIndex < typeQuantity; typeIndex += 1) {
          type = state.implicitTypes[typeIndex];
          if (type.resolve(state.result)) {
            state.result = type.construct(state.result);
            state.tag = type.tag;
            if (state.anchor !== null) {
              storeAnchor(state, state.anchor, state.result);
            }
            break;
          }
        }
      } else if (state.tag !== "!") {
        if (_hasOwnProperty.call(state.typeMap[state.kind || "fallback"], state.tag)) {
          type = state.typeMap[state.kind || "fallback"][state.tag];
        } else {
          type = null;
          const typeList = state.typeMap.multi[state.kind || "fallback"];
          for (let typeIndex = 0, typeQuantity = typeList.length; typeIndex < typeQuantity; typeIndex += 1) {
            if (state.tag.slice(0, typeList[typeIndex].tag.length) === typeList[typeIndex].tag) {
              type = typeList[typeIndex];
              break;
            }
          }
        }
        if (!type) {
          throwError(state, "unknown tag !<" + state.tag + ">");
        }
        if (state.result !== null && type.kind !== state.kind) {
          throwError(state, "unacceptable node kind for !<" + state.tag + '> tag; it should be "' + type.kind + '", not "' + state.kind + '"');
        }
        if (!type.resolve(state.result, state.tag)) {
          throwError(state, "cannot resolve a node with !<" + state.tag + "> explicit tag");
        } else {
          state.result = type.construct(state.result, state.tag);
          if (state.anchor !== null) {
            storeAnchor(state, state.anchor, state.result);
          }
        }
      }
      if (state.listener !== null) {
        state.listener("close", state);
      }
      state.depth -= 1;
      return state.tag !== null || state.anchor !== null || hasContent;
    }
    function readDocument(state) {
      const documentStart = state.position;
      let hasDirectives = false;
      let ch;
      state.version = null;
      state.checkLineBreaks = state.legacy;
      state.tagMap = /* @__PURE__ */ Object.create(null);
      state.anchorMap = /* @__PURE__ */ Object.create(null);
      while ((ch = state.input.charCodeAt(state.position)) !== 0) {
        skipSeparationSpace(state, true, -1);
        ch = state.input.charCodeAt(state.position);
        if (state.lineIndent > 0 || ch !== 37) {
          break;
        }
        hasDirectives = true;
        ch = state.input.charCodeAt(++state.position);
        let _position = state.position;
        while (ch !== 0 && !isWsOrEol(ch)) {
          ch = state.input.charCodeAt(++state.position);
        }
        const directiveName = state.input.slice(_position, state.position);
        const directiveArgs = [];
        if (directiveName.length < 1) {
          throwError(state, "directive name must not be less than one character in length");
        }
        while (ch !== 0) {
          while (isWhiteSpace(ch)) {
            ch = state.input.charCodeAt(++state.position);
          }
          if (ch === 35) {
            do {
              ch = state.input.charCodeAt(++state.position);
            } while (ch !== 0 && !isEol(ch));
            break;
          }
          if (isEol(ch)) break;
          _position = state.position;
          while (ch !== 0 && !isWsOrEol(ch)) {
            ch = state.input.charCodeAt(++state.position);
          }
          directiveArgs.push(state.input.slice(_position, state.position));
        }
        if (ch !== 0) readLineBreak(state);
        if (_hasOwnProperty.call(directiveHandlers, directiveName)) {
          directiveHandlers[directiveName](state, directiveName, directiveArgs);
        } else {
          throwWarning(state, 'unknown document directive "' + directiveName + '"');
        }
      }
      skipSeparationSpace(state, true, -1);
      if (state.lineIndent === 0 && state.input.charCodeAt(state.position) === 45 && state.input.charCodeAt(state.position + 1) === 45 && state.input.charCodeAt(state.position + 2) === 45) {
        state.position += 3;
        skipSeparationSpace(state, true, -1);
      } else if (hasDirectives) {
        throwError(state, "directives end mark is expected");
      }
      composeNode(state, state.lineIndent - 1, CONTEXT_BLOCK_OUT, false, true);
      skipSeparationSpace(state, true, -1);
      if (state.checkLineBreaks && PATTERN_NON_ASCII_LINE_BREAKS.test(state.input.slice(documentStart, state.position))) {
        throwWarning(state, "non-ASCII line breaks are interpreted as content");
      }
      state.documents.push(state.result);
      if (state.position === state.lineStart && testDocumentSeparator(state)) {
        if (state.input.charCodeAt(state.position) === 46) {
          state.position += 3;
          skipSeparationSpace(state, true, -1);
        }
        return;
      }
      if (state.position < state.length - 1) {
        throwError(state, "end of the stream or a document separator is expected");
      }
    }
    function loadDocuments(input, options) {
      input = String(input);
      options = options || {};
      if (input.length !== 0) {
        if (input.charCodeAt(input.length - 1) !== 10 && input.charCodeAt(input.length - 1) !== 13) {
          input += "\n";
        }
        if (input.charCodeAt(0) === 65279) {
          input = input.slice(1);
        }
      }
      const state = new State(input, options);
      const nullpos = input.indexOf("\0");
      if (nullpos !== -1) {
        state.position = nullpos;
        throwError(state, "null byte is not allowed in input");
      }
      state.input += "\0";
      while (state.input.charCodeAt(state.position) === 32) {
        state.lineIndent += 1;
        state.position += 1;
      }
      while (state.position < state.length - 1) {
        readDocument(state);
      }
      return state.documents;
    }
    function loadAll(input, iterator, options) {
      if (iterator !== null && typeof iterator === "object" && typeof options === "undefined") {
        options = iterator;
        iterator = null;
      }
      const documents = loadDocuments(input, options);
      if (typeof iterator !== "function") {
        return documents;
      }
      for (let index = 0, length = documents.length; index < length; index += 1) {
        iterator(documents[index]);
      }
    }
    function load(input, options) {
      const documents = loadDocuments(input, options);
      if (documents.length === 0) {
        return void 0;
      } else if (documents.length === 1) {
        return documents[0];
      }
      throw new YAMLException("expected a single document in the stream, but found more");
    }
    module2.exports.loadAll = loadAll;
    module2.exports.load = load;
  }
});

// scripts/node_modules/js-yaml/lib/dumper.js
var require_dumper = __commonJS({
  "scripts/node_modules/js-yaml/lib/dumper.js"(exports2, module2) {
    "use strict";
    var common = require_common();
    var YAMLException = require_exception();
    var DEFAULT_SCHEMA = require_default();
    var _toString = Object.prototype.toString;
    var _hasOwnProperty = Object.prototype.hasOwnProperty;
    var CHAR_BOM = 65279;
    var CHAR_TAB = 9;
    var CHAR_LINE_FEED = 10;
    var CHAR_CARRIAGE_RETURN = 13;
    var CHAR_SPACE = 32;
    var CHAR_EXCLAMATION = 33;
    var CHAR_DOUBLE_QUOTE = 34;
    var CHAR_SHARP = 35;
    var CHAR_PERCENT = 37;
    var CHAR_AMPERSAND = 38;
    var CHAR_SINGLE_QUOTE = 39;
    var CHAR_ASTERISK = 42;
    var CHAR_COMMA = 44;
    var CHAR_MINUS = 45;
    var CHAR_COLON = 58;
    var CHAR_EQUALS = 61;
    var CHAR_GREATER_THAN = 62;
    var CHAR_QUESTION = 63;
    var CHAR_COMMERCIAL_AT = 64;
    var CHAR_LEFT_SQUARE_BRACKET = 91;
    var CHAR_RIGHT_SQUARE_BRACKET = 93;
    var CHAR_GRAVE_ACCENT = 96;
    var CHAR_LEFT_CURLY_BRACKET = 123;
    var CHAR_VERTICAL_LINE = 124;
    var CHAR_RIGHT_CURLY_BRACKET = 125;
    var ESCAPE_SEQUENCES = {};
    ESCAPE_SEQUENCES[0] = "\\0";
    ESCAPE_SEQUENCES[7] = "\\a";
    ESCAPE_SEQUENCES[8] = "\\b";
    ESCAPE_SEQUENCES[9] = "\\t";
    ESCAPE_SEQUENCES[10] = "\\n";
    ESCAPE_SEQUENCES[11] = "\\v";
    ESCAPE_SEQUENCES[12] = "\\f";
    ESCAPE_SEQUENCES[13] = "\\r";
    ESCAPE_SEQUENCES[27] = "\\e";
    ESCAPE_SEQUENCES[34] = '\\"';
    ESCAPE_SEQUENCES[92] = "\\\\";
    ESCAPE_SEQUENCES[133] = "\\N";
    ESCAPE_SEQUENCES[160] = "\\_";
    ESCAPE_SEQUENCES[8232] = "\\L";
    ESCAPE_SEQUENCES[8233] = "\\P";
    var DEPRECATED_BOOLEANS_SYNTAX = [
      "y",
      "Y",
      "yes",
      "Yes",
      "YES",
      "on",
      "On",
      "ON",
      "n",
      "N",
      "no",
      "No",
      "NO",
      "off",
      "Off",
      "OFF"
    ];
    var DEPRECATED_BASE60_SYNTAX = /^[-+]?[0-9_]+(?::[0-9_]+)+(?:\.[0-9_]*)?$/;
    function compileStyleMap(schema, map) {
      if (map === null) return {};
      const result = {};
      const keys = Object.keys(map);
      for (let index = 0, length = keys.length; index < length; index += 1) {
        let tag = keys[index];
        let style = String(map[tag]);
        if (tag.slice(0, 2) === "!!") {
          tag = "tag:yaml.org,2002:" + tag.slice(2);
        }
        const type = schema.compiledTypeMap["fallback"][tag];
        if (type && _hasOwnProperty.call(type.styleAliases, style)) {
          style = type.styleAliases[style];
        }
        result[tag] = style;
      }
      return result;
    }
    function encodeHex(character) {
      let handle;
      let length;
      const string = character.toString(16).toUpperCase();
      if (character <= 255) {
        handle = "x";
        length = 2;
      } else if (character <= 65535) {
        handle = "u";
        length = 4;
      } else if (character <= 4294967295) {
        handle = "U";
        length = 8;
      } else {
        throw new YAMLException("code point within a string may not be greater than 0xFFFFFFFF");
      }
      return "\\" + handle + common.repeat("0", length - string.length) + string;
    }
    var QUOTING_TYPE_SINGLE = 1;
    var QUOTING_TYPE_DOUBLE = 2;
    function State(options) {
      this.schema = options["schema"] || DEFAULT_SCHEMA;
      this.indent = Math.max(1, options["indent"] || 2);
      this.noArrayIndent = options["noArrayIndent"] || false;
      this.skipInvalid = options["skipInvalid"] || false;
      this.flowLevel = common.isNothing(options["flowLevel"]) ? -1 : options["flowLevel"];
      this.styleMap = compileStyleMap(this.schema, options["styles"] || null);
      this.sortKeys = options["sortKeys"] || false;
      this.lineWidth = options["lineWidth"] || 80;
      this.noRefs = options["noRefs"] || false;
      this.noCompatMode = options["noCompatMode"] || false;
      this.condenseFlow = options["condenseFlow"] || false;
      this.quotingType = options["quotingType"] === '"' ? QUOTING_TYPE_DOUBLE : QUOTING_TYPE_SINGLE;
      this.forceQuotes = options["forceQuotes"] || false;
      this.replacer = typeof options["replacer"] === "function" ? options["replacer"] : null;
      this.implicitTypes = this.schema.compiledImplicit;
      this.explicitTypes = this.schema.compiledExplicit;
      this.tag = null;
      this.result = "";
      this.duplicates = [];
      this.usedDuplicates = null;
    }
    function indentString(string, spaces) {
      const ind = common.repeat(" ", spaces);
      let position = 0;
      let result = "";
      const length = string.length;
      while (position < length) {
        let line;
        const next = string.indexOf("\n", position);
        if (next === -1) {
          line = string.slice(position);
          position = length;
        } else {
          line = string.slice(position, next + 1);
          position = next + 1;
        }
        if (line.length && line !== "\n") result += ind;
        result += line;
      }
      return result;
    }
    function generateNextLine(state, level) {
      return "\n" + common.repeat(" ", state.indent * level);
    }
    function testImplicitResolving(state, str2) {
      for (let index = 0, length = state.implicitTypes.length; index < length; index += 1) {
        const type = state.implicitTypes[index];
        if (type.resolve(str2)) {
          return true;
        }
      }
      return false;
    }
    function isWhitespace(c) {
      return c === CHAR_SPACE || c === CHAR_TAB;
    }
    function isPrintable(c) {
      return c >= 32 && c <= 126 || c >= 161 && c <= 55295 && c !== 8232 && c !== 8233 || c >= 57344 && c <= 65533 && c !== CHAR_BOM || c >= 65536 && c <= 1114111;
    }
    function isNsCharOrWhitespace(c) {
      return isPrintable(c) && c !== CHAR_BOM && // - b-char
      c !== CHAR_CARRIAGE_RETURN && c !== CHAR_LINE_FEED;
    }
    function isPlainSafe2(c, prev, inblock) {
      const cIsNsCharOrWhitespace = isNsCharOrWhitespace(c);
      const cIsNsChar = cIsNsCharOrWhitespace && !isWhitespace(c);
      return (
        // ns-plain-safe
        (inblock ? cIsNsCharOrWhitespace : cIsNsCharOrWhitespace && // - c-flow-indicator
        c !== CHAR_COMMA && c !== CHAR_LEFT_SQUARE_BRACKET && c !== CHAR_RIGHT_SQUARE_BRACKET && c !== CHAR_LEFT_CURLY_BRACKET && c !== CHAR_RIGHT_CURLY_BRACKET) && // ns-plain-char
        c !== CHAR_SHARP && // false on '#'
        !(prev === CHAR_COLON && !cIsNsChar) || // false on ': '
        isNsCharOrWhitespace(prev) && !isWhitespace(prev) && c === CHAR_SHARP || // change to true on '[^ ]#'
        prev === CHAR_COLON && cIsNsChar
      );
    }
    function isPlainSafeFirst(c) {
      return isPrintable(c) && c !== CHAR_BOM && !isWhitespace(c) && // - s-white
      // - (c-indicator ::=
      // “-” | “?” | “:” | “,” | “[” | “]” | “{” | “}”
      c !== CHAR_MINUS && c !== CHAR_QUESTION && c !== CHAR_COLON && c !== CHAR_COMMA && c !== CHAR_LEFT_SQUARE_BRACKET && c !== CHAR_RIGHT_SQUARE_BRACKET && c !== CHAR_LEFT_CURLY_BRACKET && c !== CHAR_RIGHT_CURLY_BRACKET && // | “#” | “&” | “*” | “!” | “|” | “=” | “>” | “'” | “"”
      c !== CHAR_SHARP && c !== CHAR_AMPERSAND && c !== CHAR_ASTERISK && c !== CHAR_EXCLAMATION && c !== CHAR_VERTICAL_LINE && c !== CHAR_EQUALS && c !== CHAR_GREATER_THAN && c !== CHAR_SINGLE_QUOTE && c !== CHAR_DOUBLE_QUOTE && // | “%” | “@” | “`”)
      c !== CHAR_PERCENT && c !== CHAR_COMMERCIAL_AT && c !== CHAR_GRAVE_ACCENT;
    }
    function isPlainSafeLast(c) {
      return !isWhitespace(c) && c !== CHAR_COLON;
    }
    function codePointAt(string, pos) {
      const first = string.charCodeAt(pos);
      let second;
      if (first >= 55296 && first <= 56319 && pos + 1 < string.length) {
        second = string.charCodeAt(pos + 1);
        if (second >= 56320 && second <= 57343) {
          return (first - 55296) * 1024 + second - 56320 + 65536;
        }
      }
      return first;
    }
    function needIndentIndicator(string) {
      const leadingSpaceRe = /^\n* /;
      return leadingSpaceRe.test(string);
    }
    var STYLE_PLAIN = 1;
    var STYLE_SINGLE = 2;
    var STYLE_LITERAL = 3;
    var STYLE_FOLDED = 4;
    var STYLE_DOUBLE = 5;
    function chooseScalarStyle(string, singleLineOnly, indentPerLevel, lineWidth, testAmbiguousType, quotingType, forceQuotes, inblock) {
      let i;
      let char = 0;
      let prevChar = null;
      let hasLineBreak = false;
      let hasFoldableLine = false;
      const shouldTrackWidth = lineWidth !== -1;
      let previousLineBreak = -1;
      let plain = isPlainSafeFirst(codePointAt(string, 0)) && isPlainSafeLast(codePointAt(string, string.length - 1));
      if (singleLineOnly || forceQuotes) {
        for (i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
          char = codePointAt(string, i);
          if (!isPrintable(char)) {
            return STYLE_DOUBLE;
          }
          plain = plain && isPlainSafe2(char, prevChar, inblock);
          prevChar = char;
        }
      } else {
        for (i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
          char = codePointAt(string, i);
          if (char === CHAR_LINE_FEED) {
            hasLineBreak = true;
            if (shouldTrackWidth) {
              hasFoldableLine = hasFoldableLine || // Foldable line = too long, and not more-indented.
              i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ";
              previousLineBreak = i;
            }
          } else if (!isPrintable(char)) {
            return STYLE_DOUBLE;
          }
          plain = plain && isPlainSafe2(char, prevChar, inblock);
          prevChar = char;
        }
        hasFoldableLine = hasFoldableLine || shouldTrackWidth && (i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ");
      }
      if (!hasLineBreak && !hasFoldableLine) {
        if (plain && !forceQuotes && !testAmbiguousType(string)) {
          return STYLE_PLAIN;
        }
        return quotingType === QUOTING_TYPE_DOUBLE ? STYLE_DOUBLE : STYLE_SINGLE;
      }
      if (indentPerLevel > 9 && needIndentIndicator(string)) {
        return STYLE_DOUBLE;
      }
      if (!forceQuotes) {
        return hasFoldableLine ? STYLE_FOLDED : STYLE_LITERAL;
      }
      return quotingType === QUOTING_TYPE_DOUBLE ? STYLE_DOUBLE : STYLE_SINGLE;
    }
    function writeScalar(state, string, level, iskey, inblock) {
      state.dump = (function() {
        if (string.length === 0) {
          return state.quotingType === QUOTING_TYPE_DOUBLE ? '""' : "''";
        }
        if (!state.noCompatMode) {
          if (DEPRECATED_BOOLEANS_SYNTAX.indexOf(string) !== -1 || DEPRECATED_BASE60_SYNTAX.test(string)) {
            return state.quotingType === QUOTING_TYPE_DOUBLE ? '"' + string + '"' : "'" + string + "'";
          }
        }
        const indent = state.indent * Math.max(1, level);
        const lineWidth = state.lineWidth === -1 ? -1 : Math.max(Math.min(state.lineWidth, 40), state.lineWidth - indent);
        const singleLineOnly = iskey || // No block styles in flow mode.
        state.flowLevel > -1 && level >= state.flowLevel;
        function testAmbiguity(string2) {
          return testImplicitResolving(state, string2);
        }
        switch (chooseScalarStyle(
          string,
          singleLineOnly,
          state.indent,
          lineWidth,
          testAmbiguity,
          state.quotingType,
          state.forceQuotes && !iskey,
          inblock
        )) {
          case STYLE_PLAIN:
            return string;
          case STYLE_SINGLE:
            return "'" + string.replace(/'/g, "''") + "'";
          case STYLE_LITERAL:
            return "|" + blockHeader(string, state.indent) + dropEndingNewline(indentString(string, indent));
          case STYLE_FOLDED:
            return ">" + blockHeader(string, state.indent) + dropEndingNewline(indentString(foldString(string, lineWidth), indent));
          case STYLE_DOUBLE:
            return '"' + escapeString(string, lineWidth) + '"';
          default:
            throw new YAMLException("impossible error: invalid scalar style");
        }
      })();
    }
    function blockHeader(string, indentPerLevel) {
      const indentIndicator = needIndentIndicator(string) ? String(indentPerLevel) : "";
      const clip = string[string.length - 1] === "\n";
      const keep = clip && (string[string.length - 2] === "\n" || string === "\n");
      const chomp = keep ? "+" : clip ? "" : "-";
      return indentIndicator + chomp + "\n";
    }
    function dropEndingNewline(string) {
      return string[string.length - 1] === "\n" ? string.slice(0, -1) : string;
    }
    function foldString(string, width) {
      const lineRe = /(\n+)([^\n]*)/g;
      let result = (function() {
        let nextLF = string.indexOf("\n");
        nextLF = nextLF !== -1 ? nextLF : string.length;
        lineRe.lastIndex = nextLF;
        return foldLine(string.slice(0, nextLF), width);
      })();
      let prevMoreIndented = string[0] === "\n" || string[0] === " ";
      let moreIndented;
      let match;
      while (match = lineRe.exec(string)) {
        const prefix = match[1];
        const line = match[2];
        moreIndented = line[0] === " ";
        result += prefix + (!prevMoreIndented && !moreIndented && line !== "" ? "\n" : "") + foldLine(line, width);
        prevMoreIndented = moreIndented;
      }
      return result;
    }
    function foldLine(line, width) {
      if (line === "" || line[0] === " ") return line;
      const breakRe = / [^ ]/g;
      let match;
      let start = 0;
      let end;
      let curr = 0;
      let next = 0;
      let result = "";
      while (match = breakRe.exec(line)) {
        next = match.index;
        if (next - start > width) {
          end = curr > start ? curr : next;
          result += "\n" + line.slice(start, end);
          start = end + 1;
        }
        curr = next;
      }
      result += "\n";
      if (line.length - start > width && curr > start) {
        result += line.slice(start, curr) + "\n" + line.slice(curr + 1);
      } else {
        result += line.slice(start);
      }
      return result.slice(1);
    }
    function escapeString(string) {
      let result = "";
      let char = 0;
      for (let i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
        char = codePointAt(string, i);
        const escapeSeq = ESCAPE_SEQUENCES[char];
        if (!escapeSeq && isPrintable(char)) {
          result += string[i];
          if (char >= 65536) result += string[i + 1];
        } else {
          result += escapeSeq || encodeHex(char);
        }
      }
      return result;
    }
    function writeFlowSequence(state, level, object) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object.length; index < length; index += 1) {
        let value = object[index];
        if (state.replacer) {
          value = state.replacer.call(object, String(index), value);
        }
        if (writeNode(state, level, value, false, false) || typeof value === "undefined" && writeNode(state, level, null, false, false)) {
          if (_result !== "") _result += "," + (!state.condenseFlow ? " " : "");
          _result += state.dump;
        }
      }
      state.tag = _tag;
      state.dump = "[" + _result + "]";
    }
    function writeBlockSequence(state, level, object, compact) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object.length; index < length; index += 1) {
        let value = object[index];
        if (state.replacer) {
          value = state.replacer.call(object, String(index), value);
        }
        if (writeNode(state, level + 1, value, true, true, false, true) || typeof value === "undefined" && writeNode(state, level + 1, null, true, true, false, true)) {
          if (!compact || _result !== "") {
            _result += generateNextLine(state, level);
          }
          if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
            _result += "-";
          } else {
            _result += "- ";
          }
          _result += state.dump;
        }
      }
      state.tag = _tag;
      state.dump = _result || "[]";
    }
    function writeFlowMapping(state, level, object) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object);
      for (let index = 0, length = objectKeyList.length; index < length; index += 1) {
        let pairBuffer = "";
        if (_result !== "") pairBuffer += ", ";
        if (state.condenseFlow) pairBuffer += '"';
        const objectKey = objectKeyList[index];
        let objectValue = object[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object, objectKey, objectValue);
        }
        if (!writeNode(state, level, objectKey, false, false)) {
          continue;
        }
        if (state.dump.length > 1024) pairBuffer += "? ";
        pairBuffer += state.dump + (state.condenseFlow ? '"' : "") + ":" + (state.condenseFlow ? "" : " ");
        if (!writeNode(state, level, objectValue, false, false)) {
          continue;
        }
        pairBuffer += state.dump;
        _result += pairBuffer;
      }
      state.tag = _tag;
      state.dump = "{" + _result + "}";
    }
    function writeBlockMapping(state, level, object, compact) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object);
      if (state.sortKeys === true) {
        objectKeyList.sort();
      } else if (typeof state.sortKeys === "function") {
        objectKeyList.sort(state.sortKeys);
      } else if (state.sortKeys) {
        throw new YAMLException("sortKeys must be a boolean or a function");
      }
      for (let index = 0, length = objectKeyList.length; index < length; index += 1) {
        let pairBuffer = "";
        if (!compact || _result !== "") {
          pairBuffer += generateNextLine(state, level);
        }
        const objectKey = objectKeyList[index];
        let objectValue = object[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object, objectKey, objectValue);
        }
        if (!writeNode(state, level + 1, objectKey, true, true, true)) {
          continue;
        }
        const explicitPair = state.tag !== null && state.tag !== "?" || state.dump && state.dump.length > 1024;
        if (explicitPair) {
          if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
            pairBuffer += "?";
          } else {
            pairBuffer += "? ";
          }
        }
        pairBuffer += state.dump;
        if (explicitPair) {
          pairBuffer += generateNextLine(state, level);
        }
        if (!writeNode(state, level + 1, objectValue, true, explicitPair)) {
          continue;
        }
        if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
          pairBuffer += ":";
        } else {
          pairBuffer += ": ";
        }
        pairBuffer += state.dump;
        _result += pairBuffer;
      }
      state.tag = _tag;
      state.dump = _result || "{}";
    }
    function detectType(state, object, explicit) {
      const typeList = explicit ? state.explicitTypes : state.implicitTypes;
      for (let index = 0, length = typeList.length; index < length; index += 1) {
        const type = typeList[index];
        if ((type.instanceOf || type.predicate) && (!type.instanceOf || typeof object === "object" && object instanceof type.instanceOf) && (!type.predicate || type.predicate(object))) {
          if (explicit) {
            if (type.multi && type.representName) {
              state.tag = type.representName(object);
            } else {
              state.tag = type.tag;
            }
          } else {
            state.tag = "?";
          }
          if (type.represent) {
            const style = state.styleMap[type.tag] || type.defaultStyle;
            let _result;
            if (_toString.call(type.represent) === "[object Function]") {
              _result = type.represent(object, style);
            } else if (_hasOwnProperty.call(type.represent, style)) {
              _result = type.represent[style](object, style);
            } else {
              throw new YAMLException("!<" + type.tag + '> tag resolver accepts not "' + style + '" style');
            }
            state.dump = _result;
          }
          return true;
        }
      }
      return false;
    }
    function writeNode(state, level, object, block, compact, iskey, isblockseq) {
      state.tag = null;
      state.dump = object;
      if (!detectType(state, object, false)) {
        detectType(state, object, true);
      }
      const type = _toString.call(state.dump);
      const inblock = block;
      if (block) {
        block = state.flowLevel < 0 || state.flowLevel > level;
      }
      const objectOrArray = type === "[object Object]" || type === "[object Array]";
      let duplicateIndex;
      let duplicate;
      if (objectOrArray) {
        duplicateIndex = state.duplicates.indexOf(object);
        duplicate = duplicateIndex !== -1;
      }
      if (state.tag !== null && state.tag !== "?" || duplicate || state.indent !== 2 && level > 0) {
        compact = false;
      }
      if (duplicate && state.usedDuplicates[duplicateIndex]) {
        state.dump = "*ref_" + duplicateIndex;
      } else {
        if (objectOrArray && duplicate && !state.usedDuplicates[duplicateIndex]) {
          state.usedDuplicates[duplicateIndex] = true;
        }
        if (type === "[object Object]") {
          if (block && Object.keys(state.dump).length !== 0) {
            writeBlockMapping(state, level, state.dump, compact);
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + state.dump;
            }
          } else {
            writeFlowMapping(state, level, state.dump);
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + " " + state.dump;
            }
          }
        } else if (type === "[object Array]") {
          if (block && state.dump.length !== 0) {
            if (state.noArrayIndent && !isblockseq && level > 0) {
              writeBlockSequence(state, level - 1, state.dump, compact);
            } else {
              writeBlockSequence(state, level, state.dump, compact);
            }
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + state.dump;
            }
          } else {
            writeFlowSequence(state, level, state.dump);
            if (duplicate) {
              state.dump = "&ref_" + duplicateIndex + " " + state.dump;
            }
          }
        } else if (type === "[object String]") {
          if (state.tag !== "?") {
            writeScalar(state, state.dump, level, iskey, inblock);
          }
        } else if (type === "[object Undefined]") {
          return false;
        } else {
          if (state.skipInvalid) return false;
          throw new YAMLException("unacceptable kind of an object to dump " + type);
        }
        if (state.tag !== null && state.tag !== "?") {
          let tagStr = encodeURI(
            state.tag[0] === "!" ? state.tag.slice(1) : state.tag
          ).replace(/!/g, "%21");
          if (state.tag[0] === "!") {
            tagStr = "!" + tagStr;
          } else if (tagStr.slice(0, 18) === "tag:yaml.org,2002:") {
            tagStr = "!!" + tagStr.slice(18);
          } else {
            tagStr = "!<" + tagStr + ">";
          }
          state.dump = tagStr + " " + state.dump;
        }
      }
      return true;
    }
    function getDuplicateReferences(object, state) {
      const objects = [];
      const duplicatesIndexes = [];
      inspectNode(object, objects, duplicatesIndexes);
      const length = duplicatesIndexes.length;
      for (let index = 0; index < length; index += 1) {
        state.duplicates.push(objects[duplicatesIndexes[index]]);
      }
      state.usedDuplicates = new Array(length);
    }
    function inspectNode(object, objects, duplicatesIndexes) {
      if (object !== null && typeof object === "object") {
        const index = objects.indexOf(object);
        if (index !== -1) {
          if (duplicatesIndexes.indexOf(index) === -1) {
            duplicatesIndexes.push(index);
          }
        } else {
          objects.push(object);
          if (Array.isArray(object)) {
            for (let i = 0, length = object.length; i < length; i += 1) {
              inspectNode(object[i], objects, duplicatesIndexes);
            }
          } else {
            const objectKeyList = Object.keys(object);
            for (let i = 0, length = objectKeyList.length; i < length; i += 1) {
              inspectNode(object[objectKeyList[i]], objects, duplicatesIndexes);
            }
          }
        }
      }
    }
    function dump(input, options) {
      options = options || {};
      const state = new State(options);
      if (!state.noRefs) getDuplicateReferences(input, state);
      let value = input;
      if (state.replacer) {
        value = state.replacer.call({ "": value }, "", value);
      }
      if (writeNode(state, 0, value, true, true)) return state.dump + "\n";
      return "";
    }
    module2.exports.dump = dump;
  }
});

// scripts/node_modules/js-yaml/index.js
var require_js_yaml = __commonJS({
  "scripts/node_modules/js-yaml/index.js"(exports2, module2) {
    "use strict";
    var loader = require_loader();
    var dumper = require_dumper();
    function renamed(from, to) {
      return function() {
        throw new Error("Function yaml." + from + " is removed in js-yaml 4. Use yaml." + to + " instead, which is now safe by default.");
      };
    }
    module2.exports.Type = require_type();
    module2.exports.Schema = require_schema();
    module2.exports.FAILSAFE_SCHEMA = require_failsafe();
    module2.exports.JSON_SCHEMA = require_json();
    module2.exports.CORE_SCHEMA = require_core();
    module2.exports.DEFAULT_SCHEMA = require_default();
    module2.exports.load = loader.load;
    module2.exports.loadAll = loader.loadAll;
    module2.exports.dump = dumper.dump;
    module2.exports.YAMLException = require_exception();
    module2.exports.types = {
      binary: require_binary(),
      float: require_float(),
      map: require_map(),
      null: require_null(),
      pairs: require_pairs(),
      set: require_set(),
      timestamp: require_timestamp(),
      bool: require_bool(),
      int: require_int(),
      merge: require_merge(),
      omap: require_omap(),
      seq: require_seq(),
      str: require_str()
    };
    module2.exports.safeLoad = renamed("safeLoad", "load");
    module2.exports.safeLoadAll = renamed("safeLoadAll", "loadAll");
    module2.exports.safeDump = renamed("safeDump", "dump");
  }
});

// src/domains/kernel/yaml/yaml-loader.ts
function pluginLocalScriptsRoots() {
  const own = findPluginRoot(__dirname);
  return [
    // The package this code shipped in, whatever the bundle depth (runtime/scripts).
    ...own === null ? [] : [path2.join(own, "scripts")],
    // The bundled agent-team hook layout (hooks/agent-team/dist) sits three
    // levels under plugin/.
    path2.resolve(__dirname, "..", "..", "..", "scripts"),
    // Bundled hook layout (hooks/dist) and src/adapters both sit two levels under.
    path2.resolve(__dirname, "..", "..", "scripts"),
    // Source TS layout (src/domains/kernel/yaml) and src/adapters/model-discovery.
    path2.resolve(__dirname, "..", "..", "..", "..", "scripts")
  ];
}
function tryScriptsRoot(scriptsRoot) {
  try {
    const requireFrom = (0, import_node_module.createRequire)(path2.join(scriptsRoot, "package.json"));
    return requireFrom("js-yaml");
  } catch {
    return null;
  }
}
function loadYamlApi() {
  const tried = [];
  for (const scriptsRoot of pluginLocalScriptsRoots()) {
    tried.push(scriptsRoot);
    const api2 = tryScriptsRoot(scriptsRoot);
    if (api2) return api2;
  }
  try {
    return require_js_yaml();
  } catch {
  }
  const cwdRoot = path2.resolve(process.cwd(), "scripts");
  tried.push(cwdRoot);
  const api = tryScriptsRoot(cwdRoot);
  if (api) return api;
  throw new Error(
    `Guild needs the js-yaml package and could not resolve it. Fix: npm install --prefix <plugin-root>/scripts (roots tried: ${tried.join(", ")})`
  );
}
var import_node_module, path2;
var init_yaml_loader = __esm({
  "src/domains/kernel/yaml/yaml-loader.ts"() {
    import_node_module = require("node:module");
    path2 = __toESM(require("node:path"));
    init_plugin_root();
  }
});

// src/domains/kernel/ids/identifier-tokenize.ts
var init_identifier_tokenize = __esm({
  "src/domains/kernel/ids/identifier-tokenize.ts"() {
  }
});

// src/domains/kernel/collections/sealed-collections.ts
function regExpWritesLastIndex(re) {
  return re.global || re.sticky;
}
function freezeRegExpSafely(re) {
  if (regExpWritesLastIndex(re)) return false;
  Object.freeze(re);
  return true;
}
function refuseMutator(label, method) {
  return () => {
    throw new TypeError(
      `${label} is a sealed collection: ${method}() would silently change a closed vocabulary`
    );
  };
}
function sealSet(values, label = "this Set") {
  const inner = new Set(values);
  const facade = {
    [SEALED_BRAND]: "set",
    // A data property, not a getter: `inner` is unreachable from outside these closures,
    // so the size is constant for the life of the value.
    size: inner.size,
    has: (value) => inner.has(value),
    keys: () => inner.keys(),
    values: () => inner.values(),
    entries: () => inner.entries(),
    forEach: (callback, thisArg) => {
      inner.forEach((value, value2) => callback.call(thisArg, value, value2, facade));
    },
    [Symbol.iterator]: () => inner[Symbol.iterator](),
    add: refuseMutator(label, "add"),
    delete: refuseMutator(label, "delete"),
    clear: refuseMutator(label, "clear")
  };
  return Object.freeze(facade);
}
function isSealedCollection(value) {
  if (value === null || typeof value !== "object") return false;
  if (value instanceof Set || value instanceof Map) return false;
  const brand = value[SEALED_BRAND];
  return (brand === "set" || brand === "map") && Object.isFrozen(value);
}
function sealedCollectionValues(value) {
  if (!isSealedCollection(value)) return void 0;
  return [...value];
}
function deepFreeze(value, options = {}) {
  const policy = options.regexps ?? "safe";
  const seen = /* @__PURE__ */ new WeakSet();
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    const obj = node;
    if (seen.has(obj)) return;
    seen.add(obj);
    if (obj instanceof RegExp) {
      if (policy === "freeze") Object.freeze(obj);
      else if (policy === "safe") freezeRegExpSafely(obj);
      return;
    }
    if (obj instanceof Date) {
      return;
    }
    if (obj instanceof Set || obj instanceof Map) {
      throw new TypeError(
        "deepFreeze: refusing to 'freeze' a Set/Map \u2014 freeze does not close membership and the intrinsics reach past neutered own methods. Declare it with sealSet()/sealMap()."
      );
    }
    const sealedValues = sealedCollectionValues(obj);
    if (sealedValues !== void 0) {
      for (const entry of sealedValues) walk(entry);
      return;
    }
    Object.freeze(obj);
    for (const key of Reflect.ownKeys(obj)) {
      const descriptor = Object.getOwnPropertyDescriptor(obj, key);
      if (!descriptor || !("value" in descriptor)) continue;
      walk(descriptor.value);
    }
  };
  walk(value);
  return value;
}
function frozenList(items, options = {}) {
  return deepFreeze(items.slice(), options);
}
var SEALED_BRAND;
var init_sealed_collections = __esm({
  "src/domains/kernel/collections/sealed-collections.ts"() {
    SEALED_BRAND = /* @__PURE__ */ Symbol.for("guild.sealed_collection.v1");
  }
});

// src/domains/kernel/containment/path-containment.ts
function isRefused(r) {
  return "code" in r;
}
function escapes(rel3) {
  return rel3 === ".." || rel3.startsWith(`..${path3.sep}`) || path3.isAbsolute(rel3);
}
function refuse(code, detail) {
  return Object.freeze({ contained: false, code, detail });
}
function hasParentSegment(p) {
  return p.split(/[\\/]/).includes("..");
}
function lstatOrNull(p) {
  try {
    return fs2.lstatSync(p);
  } catch {
    return null;
  }
}
function isWithin(child, parent) {
  const rel3 = path3.relative(parent, child);
  return rel3 === "" || !escapes(rel3);
}
function checkContained(root, target, options = {}) {
  const policy = options.policy ?? "resolve";
  let realRoot2;
  try {
    realRoot2 = fs2.realpathSync(path3.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  const abs = path3.isAbsolute(target) ? path3.resolve(target) : path3.resolve(realRoot2, target);
  let probe = abs;
  let probeStat = null;
  for (; ; ) {
    probeStat = lstatOrNull(probe);
    if (probeStat !== null) break;
    const parent = path3.dirname(probe);
    if (parent === probe) {
      return refuse("no-existing-ancestor", `no existing ancestor of ${abs}`);
    }
    probe = parent;
  }
  if (options.requireRegularFileLeaf && probe === abs && !probeStat.isFile()) {
    const what = probeStat.isSymbolicLink() ? "symlink" : probeStat.isDirectory() ? "directory" : "special file";
    return refuse(
      "leaf-not-regular-file",
      `${abs} exists and is not a regular file (${what}); refusing to write through it`
    );
  }
  let realProbe;
  try {
    realProbe = fs2.realpathSync(probe);
  } catch {
    return refuse(
      "dangling-symlink",
      `${probe} is a symlink that does not resolve; refusing to write through it`
    );
  }
  const rel3 = path3.relative(realRoot2, realProbe);
  if (rel3 !== "" && escapes(rel3)) {
    return refuse("outside-root", `${abs} resolves outside the project root (${realProbe})`);
  }
  if (policy === "physical") {
    const parsed = path3.parse(abs);
    let walk = parsed.root;
    for (const seg of abs.slice(parsed.root.length).split(path3.sep)) {
      if (seg === "" || seg === ".") continue;
      walk = path3.join(walk, seg);
      const st = lstatOrNull(walk);
      if (st === null || !st.isSymbolicLink()) continue;
      let segReal;
      try {
        segReal = fs2.realpathSync(walk);
      } catch {
        return refuse("dangling-symlink", `${walk} is a symlink that does not resolve`);
      }
      const segRel = path3.relative(realRoot2, segReal);
      const strictlyInside = segRel !== "" && !escapes(segRel);
      if (strictlyInside) {
        return refuse("physical-symlink", `refusing \u2014 symlinked path segment: ${walk}`);
      }
    }
  }
  const tail = path3.relative(probe, abs);
  const realPath = tail === "" ? realProbe : path3.join(realProbe, tail);
  return Object.freeze({ contained: true, realRoot: realRoot2, realPath });
}
function prepareContainedWrite(root, target, options = {}) {
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  let canonRoot;
  try {
    canonRoot = fs2.realpathSync(path3.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  const abs = path3.isAbsolute(target) ? path3.resolve(target) : path3.resolve(canonRoot, target);
  const dir = path3.dirname(abs);
  const pre = checkContained(root, dir, { policy: options.policy });
  if (isRefused(pre)) return pre;
  try {
    fs2.mkdirSync(dir, { recursive: true });
  } catch (err) {
    return refuse("mkdir-failed", `could not create ${dir}: ${err?.message ?? "unknown"}`);
  }
  const post = checkContained(root, abs, options);
  if (isRefused(post)) return post;
  let realDir;
  try {
    realDir = fs2.realpathSync(dir);
  } catch {
    return refuse("dangling-symlink", `${dir} stopped resolving between the check and the write`);
  }
  return Object.freeze({
    contained: true,
    realRoot: post.realRoot,
    realPath: post.realPath,
    realDir
  });
}
var fs2, path3, CONTAINMENT_REFUSAL_CODES;
var init_path_containment = __esm({
  "src/domains/kernel/containment/path-containment.ts"() {
    fs2 = __toESM(require("node:fs"));
    path3 = __toESM(require("node:path"));
    CONTAINMENT_REFUSAL_CODES = Object.freeze([
      "root-unresolvable",
      "no-existing-ancestor",
      "dangling-symlink",
      "physical-symlink",
      "outside-root",
      "leaf-not-regular-file",
      "mkdir-failed",
      "parent-traversal",
      "destination-moved"
    ]);
  }
});

// src/domains/kernel/containment/runtime-tree-guard.ts
var RUNTIME_SUBTREE_SEGMENTS;
var init_runtime_tree_guard = __esm({
  "src/domains/kernel/containment/runtime-tree-guard.ts"() {
    init_path_containment();
    init_sealed_collections();
    RUNTIME_SUBTREE_SEGMENTS = sealSet(
      [
        "skills",
        "agents",
        "commands",
        "hooks",
        ".claude-plugin",
        "dist",
        "src",
        "templates"
      ],
      "RUNTIME_SUBTREE_SEGMENTS"
    );
  }
});

// src/domains/kernel/ports/tier-bus.ts
var BUS_TIERS, LEAD_ROLE_IDS, TIER_BUS_CONTRACT;
var init_tier_bus = __esm({
  "src/domains/kernel/ports/tier-bus.ts"() {
    init_sealed_collections();
    BUS_TIERS = frozenList(["T0", "T1", "T2"]);
    LEAD_ROLE_IDS = frozenList(["team-lead", "lead", "orchestrator"]);
    TIER_BUS_CONTRACT = deepFreeze({
      tiers: BUS_TIERS,
      upward_envelopes: { T2: "guild.handoff.v2", T1: "guild.goal_status.v1" },
      lead_roles: LEAD_ROLE_IDS,
      tier_source: "the attempt record on disk, or the run's minted binding_ref \u2014 never the payload"
    });
  }
});

// src/domains/kernel/ids/safe-ids.ts
var init_safe_ids = __esm({
  "src/domains/kernel/ids/safe-ids.ts"() {
  }
});

// src/domains/kernel/hash/canonical-hash.ts
var init_canonical_hash = __esm({
  "src/domains/kernel/hash/canonical-hash.ts"() {
  }
});

// src/domains/kernel/ids/reserved-identity-fields.ts
var path4, RESERVED_IDENTITY_FIELDS, RUN_KIND_V2_MANIFEST_RELPATH;
var init_reserved_identity_fields = __esm({
  "src/domains/kernel/ids/reserved-identity-fields.ts"() {
    path4 = __toESM(require("node:path"));
    init_path_containment();
    RESERVED_IDENTITY_FIELDS = Object.freeze([
      // logical-run
      "source_id",
      "run_id",
      "initiative_id",
      "parent_run",
      "created_at",
      "phase",
      "initial_command",
      "initial_prompt_ref",
      "controller",
      "workflow_hash",
      "settings_hash",
      "execution_refs",
      "goal_refs",
      "state",
      // execution-segment
      "lineage",
      "original_host_id",
      "host_session_id",
      "issued_controller_epoch",
      "adapter_capability_hash",
      "pins",
      "admission",
      "interval",
      "observation_manifest",
      "seal_evidence",
      // task-assignment v3
      "assignment_hash",
      "result_scope_hash",
      "grant_id",
      "goal_contributions",
      "input_refs",
      // stack task-attempt
      "assignment_ref",
      "ordinal",
      "result_refs",
      "acceptance_subject_hash",
      "accepted_by_controller_epoch",
      "receipt_loss_reconciled",
      "uncertain_effects",
      // run-binding v2
      "controller_source_id",
      "controller_host_id",
      "controller_epoch",
      "writer_grant_id",
      "writer_scope_hash",
      "logical_run_manifest_hash",
      // execution-lineage receipt
      "run_schema",
      "requested_host",
      "observed_host",
      "requested_model",
      "observed_identity",
      "authority",
      "attempt_grant_ref",
      "handoffs",
      "evidence",
      // lineage keys
      "execution_id",
      "goal_id",
      "logical_task_id",
      "attempt_id",
      "agent_instance_id",
      "request_id"
    ]);
    RUN_KIND_V2_MANIFEST_RELPATH = path4.join("lineage", "logical-run.json");
  }
});

// src/domains/kernel/bootstrap/runtime-floor.ts
var NODE_FLOOR, RUNTIME_FLOOR_REQUIREMENT;
var init_runtime_floor = __esm({
  "src/domains/kernel/bootstrap/runtime-floor.ts"() {
    NODE_FLOOR = Object.freeze({ major: 22, minor: 13 });
    RUNTIME_FLOOR_REQUIREMENT = `Node ${NODE_FLOOR.major}.${NODE_FLOOR.minor} or later, or Bun`;
  }
});

// src/domains/kernel/index.ts
var init_kernel = __esm({
  "src/domains/kernel/index.ts"() {
    init_module_manifest();
    init_yaml_loader();
    init_identifier_tokenize();
    init_sealed_collections();
    init_path_containment();
    init_runtime_tree_guard();
    init_tier_bus();
    init_plugin_root();
    init_safe_ids();
    init_canonical_hash();
    init_reserved_identity_fields();
    init_runtime_floor();
  }
});

// src/domains/config/host-capabilities-schema.ts
var UPDATE_COMMANDS, INJECTION_SUPPORT, INJECTION_SUPPORT_SET, CLAUDE_CAPABILITIES, CODEX_CAPABILITIES, NO_HOOKS, AGENTS_FILE_CAPABILITIES, REQUIRED_HOOK_EVENTS;
var init_host_capabilities_schema = __esm({
  "src/domains/config/host-capabilities-schema.ts"() {
    UPDATE_COMMANDS = {
      marketplace_cli: "claude plugin marketplace update guild && claude plugin update guild@guild",
      self_update: "guild-run update",
      reinstall_command: "curl -fsSL https://guildstack.dev/install.sh | bash -s -- --update"
    };
    INJECTION_SUPPORT = Object.freeze(["verified", "target", "absent"]);
    INJECTION_SUPPORT_SET = new Set(INJECTION_SUPPORT);
    CLAUDE_CAPABILITIES = {
      schema_version: "guild.host_capabilities.v1",
      host_kind: "claude",
      family: "claude",
      surface_kind: "cli",
      package: {
        installable: true,
        installability: "verified",
        manifest_format: "claude-plugin",
        update: { check: "marketplace_clone", apply: "marketplace_cli", command: UPDATE_COMMANDS.marketplace_cli, auto_capable: true }
      },
      bootstrap: {
        context_injection: "hookSpecificOutput.additionalContext",
        skill_autoload: true,
        prompt_transform: false,
        wrapper_injection: true
      },
      commands: { slash_commands: true, command_files: "markdown" },
      skills: { native_skills: true, skill_dir: ".claude/skills" },
      agents: { native_agents: true, agent_format: "claude-md" },
      injection: {
        // No injection probe has EVER run on any host — the capability is unbuilt (S7
        // landed the transport half only). A dispatch surface exists, so "target".
        definition_injection: false,
        definition_injection_support: "target",
        skill_bundle_injection: false,
        skill_bundle_injection_support: "target",
        dynamic_registration: false,
        dynamic_registration_support: "target",
        fallback: "prompt_text",
        definition_injection_verified_by: null,
        skill_bundle_injection_verified_by: null,
        dynamic_registration_verified_by: null
      },
      hooks: {
        // All ten events are bound in the live hooks/hooks.json (verified).
        session_start: true,
        user_prompt_submit: true,
        pre_tool_use: true,
        post_tool_use: true,
        stop: true,
        pre_compact: true,
        subagent_stop: true,
        task_created: true,
        task_completed: true,
        teammate_idle: true,
        // Documented Claude Code events. Guild registers a handler for each when the
        // package that owns its behaviour lands; the host emitting it is the fact here.
        session_end: true,
        subagent_start: true,
        tool_batch: false
      },
      permissions: {
        deny: true,
        ask: true,
        ask_mode: "pre_tool_use",
        accept_edits_without_prompt: true,
        auto_approve_tools: true,
        bypass_prompts: true,
        bypass_sandbox: false,
        permission_prompt_layer: true,
        launch_modes: {
          read_only: ["--tools", "Read,Grep,Glob"],
          ask: ["--permission-mode", "default"],
          accept_edits: ["--permission-mode", "acceptEdits"],
          auto: ["--permission-mode", "auto"],
          bypass_all: ["--permission-mode", "bypassPermissions"]
        }
      },
      dispatch: {
        tmux_processes: true,
        plain_processes: true,
        independent_agents: true,
        subagents: true,
        inline: true
      },
      interaction: {
        native_questions: true,
        terminal_prompt: true,
        file_bus_questions: true
      },
      sessions: { continue: true, resume_by_id: true, fork: true },
      structured_output: {
        native_json: true,
        schema_validation: true,
        repair_prompt: true
      },
      artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
      tools: {
        read: "native",
        search: "native",
        shell: "native",
        edit: "native",
        write: "native",
        browser: "bridge",
        web: "native",
        mcp: "native"
      },
      mcp: { stdio: true, http: false },
      models: {
        cheap: { model: "haiku" },
        mid: { model: "sonnet" },
        powerful: { model: "opus" }
      }
    };
    CODEX_CAPABILITIES = {
      schema_version: "guild.host_capabilities.v1",
      host_kind: "codex",
      family: "codex",
      surface_kind: "cli",
      // installable:false is the honest MACHINE state — the Codex renderer exists but
      // per-host-packaging.ts marks it DORMANT; a non-Claude render must not be treated
      // as installable until proven. installability:"target" records that the renderer
      // exists; both flip to verified/true at SC-3 (real Codex install + bootstrap).
      package: {
        installable: false,
        installability: "target",
        manifest_format: "codex-plugin",
        // NOT self_update (operator decision, initiative cross-host-release-
        // distribution, 2026-07-26). Codex OWNS the installed cache: `codex plugin
        // list` tracks the registered marketplace source, so a Guild-side staged
        // swap of the cache mutates manager state behind Codex's back and the next
        // `codex plugin add` reinstalls the old payload. A minted receipt also
        // cannot know a native install's channel, so a self-update could silently
        // re-clone the wrong ref. `install.sh --update` is coherent for BOTH
        // populations: receipted installs re-render properly; host-native installs
        // are detected and told the precise codex command for their registered
        // source type (git → marketplace upgrade + plugin add; local → reinstall).
        update: { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false }
      },
      bootstrap: {
        // Codex has no hookSpecificOutput injection; bootstrap rides an instruction
        // file (AGENTS.md) / the generated wrapper (ADR P0: Codex "plugin-or-skill").
        context_injection: "instruction_file",
        skill_autoload: false,
        // Verified: Codex has no native skill dir (per-host-packaging flags skills unsupported).
        prompt_transform: false,
        // INFERRED
        wrapper_injection: true
        // The generated guild-run wrapper injects bootstrap.
      },
      commands: {
        // Verified: Codex has no .md slash-command format; commands render as workflow descriptors.
        slash_commands: false,
        command_files: "none"
      },
      skills: { native_skills: false, skill_dir: null },
      // Verified (per-host-packaging).
      agents: { native_agents: false, agent_format: null },
      // Verified (per-host-packaging flags agents unsupported).
      injection: {
        // No injection probe has EVER run on any host — the capability is unbuilt (S7
        // landed the transport half only). A dispatch surface exists, so "target".
        definition_injection: false,
        definition_injection_support: "target",
        skill_bundle_injection: false,
        skill_bundle_injection_support: "target",
        dynamic_registration: false,
        dynamic_registration_support: "absent",
        fallback: "prompt_text",
        definition_injection_verified_by: null,
        skill_bundle_injection_verified_by: null,
        dynamic_registration_verified_by: null
      },
      hooks: {
        // CORRECTED (wi-04 close-out, 2026-07-26): the old "no native
        // Claude-equivalent hooks" claim was empirically false. Codex accepts a
        // Claude-shaped hooks manifest and fires both events the generated
        // codex-hooks.json registers — UserPromptSubmit has carried the prompt
        // bridge since the package existed, and SessionStart now carries the
        // update-check signal, LIVE-VERIFIED in a real codex session (the model
        // quoted the injected line verbatim). Remaining events stay false until
        // individually verified.
        session_start: true,
        user_prompt_submit: true,
        // CONFIRMED ON-BOX (issue #94, codex-cli 0.146.0, isolated CODEX_HOME).
        // A PreToolUse hook emitting the Claude-shaped
        // {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny"}}
        // BLOCKS the tool call:
        //     hook: PreToolUse Blocked
        //     ERROR codex_core::tools::router: error=Command blocked by PreToolUse hook: …
        // and the model stops. CONTROL (same config, non-matching command) reached
        // `hook: PreToolUse Completed` and executed — so the deny, not the sandbox,
        // is causal. This retires the old INFERRED `false` (never verified).
        //
        // CAVEAT THAT DOES NOT BELONG IN THIS BOOLEAN, but governs how it may be
        // consumed: codex gates hooks behind PERSISTED HOOK TRUST. With the same
        // hooks.json but no trust, the hook SILENTLY never runs (no warning, tool
        // executes). So "codex supports PreToolUse deny" (this row) must never be
        // read as "enforcement is live on this box" — that needs a probe of actual
        // execution (probeCodexPreToolUseEnforcement, scripts/lib/pane-adapter.ts),
        // which is what the codex-pane bypass flag is gated on.
        pre_tool_use: true,
        post_tool_use: false,
        stop: false,
        pre_compact: false,
        subagent_stop: false,
        task_created: false,
        task_completed: false,
        teammate_idle: false,
        session_end: false,
        subagent_start: false,
        tool_batch: false
      },
      permissions: {
        // `deny` CONFIRMED ON-BOX (issue #94) — see hooks.pre_tool_use above: a
        // PreToolUse hook decision of "deny" is honoured and blocks the call.
        deny: true,
        ask: true,
        // Codex prompts for approval by default.
        // STILL NULL, DELIBERATELY. Codex has a PreToolUse DENY layer but no
        // PreToolUse ASK primitive (`permissionDecision:"ask"` is not an accepted
        // codex decision). Guild's own enforcement already handles this: the
        // manifest written by write-host-capability.ts carries
        // `tool_support.pre_tool_use_ask: false` for every non-Claude-CLI host, and
        // hooks/pre-tool-use.ts's HK-07 gate degrades ask -> file-bus
        // approval_request + `deny`. VERIFIED end-to-end for codex in issue #94.
        // Flipping this to "pre_tool_use" would re-enable an ask codex rejects.
        ask_mode: null,
        accept_edits_without_prompt: false,
        // INFERRED
        auto_approve_tools: false,
        // INFERRED
        bypass_prompts: true,
        // Codex YOLO / --dangerously-bypass exists (AC19).
        bypass_sandbox: true,
        // INFERRED — YOLO bypasses the sandbox.
        permission_prompt_layer: false,
        // INFERRED
        launch_modes: {
          // INFERRED — only bypass_all has a well-known Codex flag today. ask/auto/
          // accept_edits/read_only recipes are confirmed at L3; OMITTED here rather
          // than guessed, so their absence reads as "degrade/record", not "supported".
          // CONFIRMED ON-BOX (issue #94, codex-cli 0.146.0): the flag exists and
          // takes effect. Note what it does NOT do — a PreToolUse hook deny still
          // blocked the tool call under this flag, so the bypass suppresses codex's
          // own approval/sandbox layer and leaves Guild's gate intact.
          bypass_all: ["--dangerously-bypass-approvals-and-sandbox"]
        }
      },
      dispatch: {
        tmux_processes: true,
        // Codex is a CLI process — tmux panes work.
        plain_processes: true,
        independent_agents: false,
        // INFERRED — no native agent-team primitive.
        subagents: false,
        // INFERRED
        inline: true
      },
      interaction: {
        native_questions: false,
        // INFERRED — no AskUserQuestion equivalent; use terminal/file-bus.
        terminal_prompt: true,
        file_bus_questions: true
        // Guild file-bus approval works on any FS host.
      },
      sessions: {
        continue: true,
        // INFERRED — Codex has session continuation.
        resume_by_id: true,
        // INFERRED
        fork: false
        // INFERRED
      },
      structured_output: {
        native_json: false,
        // INFERRED — no guaranteed native JSON mode; use fenced-block + repair.
        schema_validation: false,
        // Guild-side validation (validateHandoffV2) instead.
        repair_prompt: true
        // Bounded repair prompt is the fallback (ADR §Result contracts).
      },
      artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
      tools: {
        read: "native",
        search: "native",
        shell: "native",
        edit: "native",
        write: "native",
        browser: "none",
        // INFERRED — no native browser; record fallback (AC29).
        web: "emulated",
        // INFERRED
        mcp: "native"
        // Codex supports stdio MCP.
      },
      mcp: { stdio: true, http: false },
      // Verified: Codex supports stdio MCP only (per-host-packaging flags HTTP unsupported).
      models: {
        // Codex model ids are host-specific and not pinned in this repo yet; null =
        // "no Guild-mapped model at this tier" (settings models.tiers.codex is null today).
        cheap: { model: null },
        mid: { model: null },
        powerful: { model: null }
      }
    };
    NO_HOOKS = {
      session_start: false,
      user_prompt_submit: false,
      pre_tool_use: false,
      post_tool_use: false,
      stop: false,
      pre_compact: false,
      subagent_stop: false,
      task_created: false,
      task_completed: false,
      teammate_idle: false,
      session_end: false,
      subagent_start: false,
      tool_batch: false
    };
    AGENTS_FILE_CAPABILITIES = {
      schema_version: "guild.host_capabilities.v1",
      host_kind: "agents-file",
      family: "agents",
      surface_kind: "file",
      package: {
        installable: false,
        installability: "target",
        manifest_format: "agents-file",
        update: { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false }
      },
      bootstrap: {
        context_injection: "instruction_file",
        skill_autoload: false,
        prompt_transform: false,
        wrapper_injection: true
      },
      commands: { slash_commands: false, command_files: "none" },
      skills: { native_skills: false, skill_dir: ".agents/skills/guild" },
      agents: { native_agents: false, agent_format: null },
      injection: {
        // No dispatch surface ⇒ nothing to inject INTO. Structural, not pessimistic.
        definition_injection: false,
        definition_injection_support: "absent",
        skill_bundle_injection: false,
        skill_bundle_injection_support: "absent",
        dynamic_registration: false,
        dynamic_registration_support: "absent",
        fallback: "none",
        definition_injection_verified_by: null,
        skill_bundle_injection_verified_by: null,
        dynamic_registration_verified_by: null
      },
      hooks: NO_HOOKS,
      permissions: {
        deny: false,
        ask: true,
        ask_mode: null,
        accept_edits_without_prompt: false,
        auto_approve_tools: false,
        bypass_prompts: false,
        bypass_sandbox: false,
        permission_prompt_layer: false,
        launch_modes: {}
      },
      dispatch: {
        tmux_processes: false,
        plain_processes: false,
        independent_agents: false,
        subagents: false,
        inline: false
      },
      interaction: {
        native_questions: false,
        terminal_prompt: false,
        file_bus_questions: true
      },
      sessions: { continue: false, resume_by_id: false, fork: false },
      structured_output: {
        native_json: false,
        schema_validation: false,
        repair_prompt: true
      },
      artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
      tools: {
        read: "native",
        search: "native",
        shell: "native",
        edit: "native",
        write: "native",
        browser: "none",
        web: "emulated",
        mcp: "none"
      },
      mcp: { stdio: false, http: false },
      models: {
        cheap: { model: null },
        mid: { model: null },
        powerful: { model: null }
      }
    };
    REQUIRED_HOOK_EVENTS = Object.freeze([
      "session_start",
      "user_prompt_submit",
      "pre_tool_use",
      "post_tool_use",
      "stop",
      "pre_compact",
      "subagent_stop",
      "task_created",
      "task_completed",
      "teammate_idle",
      "session_end",
      "subagent_start",
      "tool_batch"
    ]);
  }
});

// src/domains/config/host-registry-schema.ts
function inferredCaps(host_kind, family, surface_kind = "cli", dispatch_selectable = surface_kind === "cli") {
  return {
    schema_version: "guild.host_capabilities.v1",
    host_kind,
    family,
    // Must equal the registry entry's top-level surface_kind (cross-field invariant,
    // enforced by validateHostRegistryEntry). `.agents` is a file surface, not cli.
    surface_kind,
    package: {
      installable: false,
      installability: "target",
      manifest_format: `${host_kind}-package`,
      // AC-7 by surface: cli = Guild-owned wrapper packages → guild-run
      // self-update; file = AGENTS-file packages → reinstall command (notify +
      // one command, no daemon); app = refused install surfaces → no check, no
      // apply (degrades to notify-only prose; the recorded loss IS this row).
      update: surface_kind === "cli" ? { check: "receipt", apply: "self_update", command: UPDATE_COMMANDS.self_update, auto_capable: false } : surface_kind === "file" ? { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false } : { check: "none", apply: "none", command: null, auto_capable: false }
    },
    bootstrap: {
      context_injection: "instruction_file",
      skill_autoload: false,
      prompt_transform: false,
      wrapper_injection: true
    },
    commands: { slash_commands: false, command_files: "none" },
    skills: { native_skills: false, skill_dir: null },
    agents: { native_agents: false, agent_format: null },
    // cap-loc-D11 — injection facts derived STRUCTURALLY from the surface kind.
    // A `cli` surface has somewhere to dispatch a lane, so injection is an
    // unproven TARGET. An `app` or `file` surface has no pane to dispatch into
    // (see the AGENTS_FILE / kiro / qoder / trae rows: `dispatch_selectable:
    // false`), so there is nothing to inject INTO — `absent`, and nothing to
    // degrade to either. That is a structural fact, not pessimism.
    //
    // NO ROW STARTS `verified`: injection is unbuilt, so no probe of it has ever
    // run on any host. A row flips only on a real probe receipt (E3 / cap-loc-D12).
    injection: dispatch_selectable ? {
      definition_injection: false,
      definition_injection_support: "target",
      skill_bundle_injection: false,
      skill_bundle_injection_support: "target",
      dynamic_registration: false,
      dynamic_registration_support: "absent",
      fallback: "prompt_text",
      definition_injection_verified_by: null,
      skill_bundle_injection_verified_by: null,
      dynamic_registration_verified_by: null
    } : {
      definition_injection: false,
      definition_injection_support: "absent",
      skill_bundle_injection: false,
      skill_bundle_injection_support: "absent",
      dynamic_registration: false,
      dynamic_registration_support: "absent",
      fallback: "none",
      definition_injection_verified_by: null,
      skill_bundle_injection_verified_by: null,
      dynamic_registration_verified_by: null
    },
    hooks: {
      session_start: false,
      user_prompt_submit: false,
      pre_tool_use: false,
      post_tool_use: false,
      stop: false,
      pre_compact: false,
      subagent_stop: false,
      task_created: false,
      task_completed: false,
      teammate_idle: false,
      session_end: false,
      subagent_start: false,
      tool_batch: false
    },
    permissions: {
      deny: false,
      ask: true,
      ask_mode: null,
      accept_edits_without_prompt: false,
      auto_approve_tools: false,
      bypass_prompts: false,
      bypass_sandbox: false,
      permission_prompt_layer: false,
      launch_modes: {}
    },
    dispatch: {
      tmux_processes: true,
      plain_processes: true,
      independent_agents: false,
      subagents: false,
      inline: true
    },
    interaction: { native_questions: false, terminal_prompt: true, file_bus_questions: true },
    sessions: { continue: false, resume_by_id: false, fork: false },
    structured_output: { native_json: false, schema_validation: false, repair_prompt: true },
    artifacts: { direct_filesystem: true, file_bus: true, app_upload: false },
    tools: {
      read: "native",
      search: "native",
      shell: "native",
      edit: "native",
      write: "native",
      browser: "none",
      web: "emulated",
      mcp: "none"
    },
    mcp: { stdio: false, http: false },
    models: { cheap: { model: null }, mid: { model: null }, powerful: { model: null } }
  };
}
function hostRow3_4(host_id, family, surface_kind, bin, marker) {
  const dispatch_selectable = surface_kind === "cli";
  const capabilities = inferredCaps(host_id, family, surface_kind, dispatch_selectable);
  capabilities.package.update = { check: "receipt", apply: "reinstall_command", command: UPDATE_COMMANDS.reinstall_command, auto_capable: false };
  return {
    schema_version: "guild.host_registry.v1",
    host_id,
    family,
    adapter_binding: "self",
    surface_kind,
    detection: { bin, requires_auth: false, auth_probe: "none", subcommand: null, marker },
    installability: "target",
    result_adapter: false,
    dispatch_selectable,
    capabilities,
    provenance: "inferred"
  };
}
var HOST_IDS, HOST_FAMILIES, AUTH_PROBES, CLAUDE_ENTRY, CODEX_ENTRY, AGENTS_FILE_ENTRY, PI_ENTRY, ANTIGRAVITY_ENTRY, CLAUDE_APP_ENTRY, CLAUDE_WEB_ENTRY, CODEX_APP_ENTRY, CLAUDE_AI_CONNECTOR_ENTRY, CURSOR_ENTRY, GITHUB_COPILOT_ENTRY, OPENCODE_ENTRY, ROVO_DEV_ENTRY, KIRO_ENTRY, QODER_ENTRY, TRAE_ENTRY, GEMINI_CLI_ENTRY, DEVIN_DESKTOP_ENTRY, FACTORY_DROID_ENTRY, QWEN_CODE_ENTRY, CLINE_ENTRY, AMP_ENTRY, GOOSE_ENTRY, AIDER_ENTRY, HOST_REGISTRY_ROWS, HOST_ID_SET, FAMILY_SET, AUTH_PROBE_SET;
var init_host_registry_schema = __esm({
  "src/domains/config/host-registry-schema.ts"() {
    init_kernel();
    init_host_capabilities_schema();
    HOST_IDS = Object.freeze([
      // keep CLI/file (5)
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      // keep-as-refuse (4) — RETAINED verbatim
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector",
      // new CLI-with-binary (4) — verified_multi_host L0 ADR §2.1
      "cursor",
      "github-copilot",
      "opencode",
      "rovo-dev",
      // IDE-embedded (3) — own adapter maps since 3.4.0; runtime still binds agents-file.
      // `trae-cn` is NOT distinct — it folds into `trae` (L0 ADR §9).
      "kiro",
      "qoder",
      "trae",
      // added in 3.4.0 (8), each at the level its documentation supports. host id set = 24.
      "gemini-cli",
      "devin-desktop",
      "factory-droid",
      "qwen-code",
      "cline",
      "amp",
      "goose",
      "aider"
    ]);
    HOST_FAMILIES = Object.freeze([
      "claude",
      "codex",
      "agents",
      "pi",
      "antigravity",
      "cursor",
      "copilot",
      "opencode",
      "rovo",
      "kiro",
      "qoder",
      "trae",
      "gemini",
      "devin",
      "factory",
      "qwen",
      "cline",
      "amp",
      "goose",
      "aider"
    ]);
    AUTH_PROBES = Object.freeze([
      "codex_stored_or_env",
      "none",
      "cursor_stored",
      "gh_auth",
      "opencode_stored_or_env",
      "acli_stored"
    ]);
    CLAUDE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-code-cli",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "claude", requires_auth: false, auth_probe: "none" },
      installability: "native",
      result_adapter: false,
      // Claude is the reference author host, not a cross reviewer for itself.
      dispatch_selectable: true,
      capabilities: CLAUDE_CAPABILITIES,
      provenance: "verified"
    };
    CODEX_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "codex-cli",
      family: "codex",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "codex", requires_auth: true, auth_probe: "codex_stored_or_env" },
      // installability:"target" mirrors the P0 capability row (renderer exists, install unproven).
      installability: "target",
      result_adapter: true,
      // The only selectable cross reviewer today (provider-detect codex-plugin/codex-cli).
      dispatch_selectable: true,
      capabilities: CODEX_CAPABILITIES,
      provenance: "verified"
      // columns verified from plugin facts; the embedded caps row carries its own INFERRED notes.
    };
    AGENTS_FILE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "agents-file",
      family: "agents",
      // "self": agents-file is the universal AGENTS.md adapter/renderer ITSELF (the IDE rows
      // dereference it via adapter_binding: "agents-file"; this row is the target of that binding).
      adapter_binding: "self",
      // `agents-file` is the universal AGENTS.md package target — a FILE surface, not a CLI.
      surface_kind: "file",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "target",
      result_adapter: false,
      // INFERRED — no cross-review adapter; verify at live-host availability.
      // FLIPPED from `true` (gap-audit C-agents-file), applying the SAME G4b
      // host-reachability rule that flipped kiro/qoder/trae — see KIRO_ENTRY's comment.
      // The prior value was annotated INFERRED with the rationale "a host consuming
      // AGENTS.md can run a lane". That is a true statement about the CLASS of consuming
      // hosts, but `dispatch_selectable` is read per-ROW as "a lane can be dispatched into
      // THIS row", and under that reading it is false by construction:
      //   - `agents-file` is not a member of the `HostKind` union (host-types.ts), so no
      //     TeamBackend/pane path can name it;
      //   - the generic pane adapter requires `surface_kind:"cli"` (pane-adapter.ts), and
      //     this row is `surface_kind:"file"` — no PaneAdapter exists or can exist;
      //   - guild-run-wrapper.ts takes a `HostKind`, so it cannot wrap this row either;
      //   - decisively, THIS ROW'S OWN ADAPTER refuses: createAgentsFileAdapter().dispatch()
      //     returns `status:"degraded"`, `command:null`, "agents-file is an instruction
      //     package target, not a process launcher".
      // The G4b lane carved this row out as a documented exception rather than flipping it.
      // That carve-out is superseded here because the field has REAL per-row consumers that
      // read it as selectability: config-cli.ts builds the operator-pinnable host set from
      // `dispatch_selectable === true`, and role-model-schema.ts picks the host/advisory
      // substrate from `installability !== "none" && dispatch_selectable`. With `true` and
      // `installability:"target"`, Guild could select `agents-file` as a run's host substrate
      // and then dispatch into an adapter that returns `command: null`. A concrete
      // AGENTS.md-consuming host carries its OWN row (kiro/qoder/trae dereference this one);
      // this row is the render TARGET, never a dispatch destination.
      dispatch_selectable: false,
      capabilities: AGENTS_FILE_CAPABILITIES,
      // file surface — matches top-level surface_kind.
      provenance: "inferred"
    };
    PI_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "pi-cli",
      family: "pi",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "pi", requires_auth: false, auth_probe: "none" },
      // VERIFIED on-host 2026-06-16: `pi` 0.79.3 at /opt/homebrew/bin/pi.
      installability: "target",
      // VERIFIED-as-target: CLI present; Guild-package install into pi unproven.
      result_adapter: false,
      // VERIFIED: no Guild cross-review adapter ships for pi (detect-only, provider-detect.ts:206).
      dispatch_selectable: true,
      // VERIFIED: pi is a CLI process a lane can run on.
      capabilities: {
        ...inferredCaps("pi-cli", "pi"),
        // VERIFIED on-host (pi --help, 0.79.3):
        sessions: { continue: true, resume_by_id: true, fork: true },
        // --continue/-c, --resume/-r + --session-id, --fork
        structured_output: { native_json: true, schema_validation: false, repair_prompt: true },
        // --mode json
        permissions: {
          ...inferredCaps("pi-cli", "pi").permissions,
          // G4b: carries forward the Phase-1 hand-authored host-capabilities-schema.ts
          // PI_CAPABILITIES.permissions.deny value (a field the inferredCaps() default
          // left false) — pi's --tools allowlist lets an invocation deny specific tools,
          // so `deny:true` is the correct capability. Recorded here (not just in the
          // now-superseded PI_CAPABILITIES row) so the registry stays the single source.
          deny: true
        }
      },
      provenance: "verified"
      // 3 columns + detection live-checked; browser rung still INFERRED (adapter-fallback-ladders INFERRED_HOSTS).
    };
    ANTIGRAVITY_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "antigravity-cli",
      family: "antigravity",
      adapter_binding: "self",
      surface_kind: "cli",
      // VERIFIED on-host 2026-06-16: the CLI is `agy` 1.0.8 (~/.local/bin/agy) — NOT `antigravity`. Detection bin corrected.
      detection: { bin: "agy", requires_auth: false, auth_probe: "none" },
      installability: "target",
      // VERIFIED-as-target: CLI present; Guild-package install unproven.
      result_adapter: false,
      // VERIFIED: no Guild cross-review adapter ships for antigravity (detect-only, provider-detect.ts:207).
      dispatch_selectable: true,
      // VERIFIED: agy is a CLI process a lane can run on.
      capabilities: {
        ...inferredCaps("antigravity-cli", "antigravity"),
        // VERIFIED on-host (agy --help, 1.0.8):
        sessions: { continue: true, resume_by_id: true, fork: false },
        // --continue/-c, --conversation <id>; no fork flag
        permissions: {
          ...inferredCaps("antigravity-cli", "antigravity").permissions,
          bypass_prompts: true,
          // --dangerously-skip-permissions auto-approves all tool-permission prompts (agy also has a separate --sandbox restrict toggle)
          launch_modes: { bypass_all: ["--dangerously-skip-permissions"] },
          // G4b: carries forward two Phase-1 hand-authored host-capabilities-schema.ts
          // ANTIGRAVITY_CAPABILITIES fields the inferredCaps() default did not set —
          // `deny` (agy can refuse a tool) and `bypass_sandbox` (the same
          // --dangerously-skip-permissions flag that sets bypass_prompts above also lifts
          // the sandbox restriction agy's separate --sandbox toggle would otherwise apply).
          // Recorded here so the registry — not a second hand-authored row — is the one
          // source of truth (closes the "two diverged capability truths" audit finding).
          deny: true,
          bypass_sandbox: true
        }
      },
      provenance: "verified"
      // 3 columns + detection live-checked; browser rung still INFERRED (adapter-fallback-ladders INFERRED_HOSTS).
    };
    CLAUDE_APP_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-code-app",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("claude-code-app", "claude", "app"),
      provenance: "inferred"
    };
    CLAUDE_WEB_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-code-web",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("claude-code-web", "claude", "app"),
      provenance: "inferred"
    };
    CODEX_APP_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "codex-app",
      family: "codex",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("codex-app", "codex", "app"),
      provenance: "inferred"
    };
    CLAUDE_AI_CONNECTOR_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "claude-ai-connector",
      family: "claude",
      adapter_binding: "self",
      surface_kind: "app",
      detection: { bin: null, requires_auth: false, auth_probe: "none" },
      installability: "none",
      result_adapter: false,
      dispatch_selectable: false,
      capabilities: inferredCaps("claude-ai-connector", "claude", "app"),
      provenance: "inferred"
    };
    CURSOR_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "cursor",
      family: "cursor",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "cursor-agent", requires_auth: true, auth_probe: "cursor_stored", subcommand: null, marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("cursor", "cursor", "cli"),
      // STAYS inferred (issue #110): detection bin + `-p` flag shape + requires_auth
      // were live-checked 2026-07-30, but no authenticated completion has run —
      // partial verification does not flip the row.
      provenance: "inferred"
    };
    GITHUB_COPILOT_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "github-copilot",
      family: "copilot",
      adapter_binding: "self",
      surface_kind: "cli",
      // capability is a subcommand of the shared `gh` bin (`gh copilot`).
      detection: { bin: "gh", requires_auth: true, auth_probe: "gh_auth", subcommand: "copilot", marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("github-copilot", "copilot", "cli"),
      // Columns + detection live-checked 2026-07-30 (issue #104/#110): `gh copilot -p`
      // real completion end to end through guild-run; per-host receipt + live
      // self-update swap. Capability RUNGS stay INFERRED (adapter-fallback-ladders
      // INFERRED_HOSTS) until all cells are live-verified.
      provenance: "verified"
    };
    OPENCODE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "opencode",
      family: "opencode",
      adapter_binding: "self",
      surface_kind: "cli",
      detection: { bin: "opencode", requires_auth: true, auth_probe: "opencode_stored_or_env", subcommand: null, marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("opencode", "opencode", "cli"),
      // Columns + detection live-checked 2026-07-30 (issue #104/#110): real completion
      // via `opencode run` (the `-p` shape was refuted and corrected, PR #109);
      // per-host receipt + live self-update swap. Capability RUNGS stay INFERRED
      // (adapter-fallback-ladders INFERRED_HOSTS) until all cells are live-verified.
      provenance: "verified"
    };
    ROVO_DEV_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "rovo-dev",
      family: "rovo",
      adapter_binding: "self",
      surface_kind: "cli",
      // capability is a subcommand of the shared `acli` bin (`acli rovodev`).
      detection: { bin: "acli", requires_auth: true, auth_probe: "acli_stored", subcommand: "rovodev", marker: null },
      installability: "target",
      result_adapter: false,
      dispatch_selectable: true,
      capabilities: inferredCaps("rovo-dev", "rovo", "cli"),
      provenance: "inferred"
    };
    KIRO_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "kiro",
      family: "kiro",
      // Own adapter map since 3.4.0 (src/adapters/kiro/map.json); its package is still the
      // universal AGENTS.md package, so the runtime adapter stays the agents-file binding.
      adapter_binding: "agents-file",
      surface_kind: "file",
      detection: {
        bin: null,
        requires_auth: false,
        auth_probe: "none",
        subcommand: null,
        marker: { config_dir: ".kiro", scope: "project", agents_placement: "AGENTS.md" }
      },
      installability: "target",
      result_adapter: false,
      // G4b (host-reachability audit): FLIPPED from true — an agents-file surface is a
      // FILE the host reads (root AGENTS.md), never a pane a lane can be dispatched into.
      // `dispatch_selectable:true` was a lie: no HostKind member, no PaneAdapter, no
      // legacy hand-authored HOST_CAPABILITY_ROWS row ever backed it (confirmed
      // unreachable through EVERY dispatch surface; the registry-DERIVED map now carries
      // a row per registry id, but a capability row is not a dispatch surface). The
      // honest column for a pane-less file surface is false.
      dispatch_selectable: false,
      capabilities: inferredCaps("kiro", "kiro", "file"),
      provenance: "inferred"
    };
    QODER_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "qoder",
      family: "qoder",
      // Own adapter map since 3.4.0 (src/adapters/qoder/map.json); its package is still the
      // universal AGENTS.md package, so the runtime adapter stays the agents-file binding.
      adapter_binding: "agents-file",
      surface_kind: "file",
      detection: {
        bin: null,
        requires_auth: false,
        auth_probe: "none",
        subcommand: null,
        marker: { config_dir: ".qoder", scope: "project", agents_placement: "AGENTS.md" }
      },
      installability: "target",
      result_adapter: false,
      // G4b: FLIPPED from true (see KIRO_ENTRY comment — agents-file is a file surface,
      // never a pane; dispatch_selectable:true was unreachable-through-every-surface).
      dispatch_selectable: false,
      capabilities: inferredCaps("qoder", "qoder", "file"),
      provenance: "inferred"
    };
    TRAE_ENTRY = {
      schema_version: "guild.host_registry.v1",
      host_id: "trae",
      family: "trae",
      // Own adapter map since 3.4.0 (src/adapters/trae/map.json); its package is still the
      // universal AGENTS.md package, so the runtime adapter stays the agents-file binding.
      adapter_binding: "agents-file",
      surface_kind: "file",
      detection: {
        bin: null,
        requires_auth: false,
        auth_probe: "none",
        subcommand: null,
        marker: { config_dir: ".trae", scope: "project", agents_placement: "AGENTS.md" }
      },
      installability: "target",
      result_adapter: false,
      // G4b: FLIPPED from true (see KIRO_ENTRY comment — agents-file is a file surface,
      // never a pane; dispatch_selectable:true was unreachable-through-every-surface).
      dispatch_selectable: false,
      capabilities: inferredCaps("trae", "trae", "file"),
      provenance: "inferred"
    };
    GEMINI_CLI_ENTRY = hostRow3_4("gemini-cli", "gemini", "cli", "gemini", null);
    DEVIN_DESKTOP_ENTRY = hostRow3_4("devin-desktop", "devin", "app", null, { config_dir: ".devin", scope: "either", agents_placement: "AGENTS.md" });
    FACTORY_DROID_ENTRY = hostRow3_4("factory-droid", "factory", "cli", "droid", null);
    QWEN_CODE_ENTRY = hostRow3_4("qwen-code", "qwen", "cli", "qwen", null);
    CLINE_ENTRY = hostRow3_4("cline", "cline", "cli", "cline", { config_dir: ".clinerules", scope: "project", agents_placement: "AGENTS.md" });
    AMP_ENTRY = hostRow3_4("amp", "amp", "cli", "amp", null);
    GOOSE_ENTRY = hostRow3_4("goose", "goose", "cli", "goose", null);
    AIDER_ENTRY = hostRow3_4("aider", "aider", "cli", "aider", null);
    HOST_REGISTRY_ROWS = deepFreeze({
      "claude-code-cli": CLAUDE_ENTRY,
      "codex-cli": CODEX_ENTRY,
      "pi-cli": PI_ENTRY,
      "antigravity-cli": ANTIGRAVITY_ENTRY,
      "agents-file": AGENTS_FILE_ENTRY,
      "claude-code-app": CLAUDE_APP_ENTRY,
      "claude-code-web": CLAUDE_WEB_ENTRY,
      "codex-app": CODEX_APP_ENTRY,
      "claude-ai-connector": CLAUDE_AI_CONNECTOR_ENTRY,
      cursor: CURSOR_ENTRY,
      "github-copilot": GITHUB_COPILOT_ENTRY,
      opencode: OPENCODE_ENTRY,
      "rovo-dev": ROVO_DEV_ENTRY,
      kiro: KIRO_ENTRY,
      qoder: QODER_ENTRY,
      trae: TRAE_ENTRY,
      "gemini-cli": GEMINI_CLI_ENTRY,
      "devin-desktop": DEVIN_DESKTOP_ENTRY,
      "factory-droid": FACTORY_DROID_ENTRY,
      "qwen-code": QWEN_CODE_ENTRY,
      cline: CLINE_ENTRY,
      amp: AMP_ENTRY,
      goose: GOOSE_ENTRY,
      aider: AIDER_ENTRY
    });
    HOST_ID_SET = new Set(HOST_IDS);
    FAMILY_SET = new Set(HOST_FAMILIES);
    AUTH_PROBE_SET = new Set(AUTH_PROBES);
  }
});

// src/domains/config/host-id-namespace.ts
function normalizeHostId(value) {
  const s = value.trim();
  if (HOST_ID_SET2.has(s)) return s;
  return LEGACY_HOST_ALIASES[s] ?? null;
}
var HOST_ID_SET2, LEGACY_HOST_ALIASES;
var init_host_id_namespace = __esm({
  "src/domains/config/host-id-namespace.ts"() {
    init_host_registry_schema();
    HOST_ID_SET2 = new Set(HOST_IDS);
    LEGACY_HOST_ALIASES = {
      claude: "claude-code-cli",
      "claude-code-desktop": "claude-code-app",
      codex: "codex-cli",
      "codex-plugin": "codex-cli",
      agents: "agents-file",
      ".agents": "agents-file",
      pi: "pi-cli",
      antigravity: "antigravity-cli",
      "antigravity-2": "antigravity-cli"
    };
  }
});

// src/domains/config/adapter-fallback-ladders.ts
var RUNGS, ADAPTER_SURFACES, INFERRED_HOSTS, RUNG_SET, SURFACE_SET;
var init_adapter_fallback_ladders = __esm({
  "src/domains/config/adapter-fallback-ladders.ts"() {
    init_host_registry_schema();
    init_kernel();
    RUNGS = Object.freeze(["native", "wrapped", "bridged", "emulated", "degraded"]);
    ADAPTER_SURFACES = Object.freeze(["interaction", "session", "semantic_tool", "browser"]);
    INFERRED_HOSTS = sealSet([
      "agents-file",
      "pi-cli",
      "antigravity-cli",
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector",
      // verified-multi-host new hosts — off-box target rows, no live-host verification yet.
      "cursor",
      "github-copilot",
      "opencode",
      "rovo-dev",
      "kiro",
      "qoder",
      "trae",
      // added in 3.4.0 (rungs not yet live-verified).
      "gemini-cli",
      "devin-desktop",
      "factory-droid",
      "qwen-code",
      "cline",
      "amp",
      "goose",
      "aider"
    ], "INFERRED_HOSTS");
    RUNG_SET = new Set(RUNGS);
    SURFACE_SET = new Set(ADAPTER_SURFACES);
  }
});

// src/domains/config/host-profiles-validate.ts
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function validateHostProfiles(hp) {
  const rejects = [];
  for (const [hostId, entry] of Object.entries(hp)) {
    const canonicalHostId = normalizeHostId(hostId);
    if (!canonicalHostId) {
      rejects.push(
        `unknown host_profiles host_id "${hostId}" (closed key set \u2014 valid: ${[...KNOWN_HOST_IDS].join("|")})`
      );
      continue;
    }
    if (!isPlainObject(entry)) {
      rejects.push(`host_profiles["${hostId}"] must be an object { models?, enabled? }`);
      continue;
    }
    const e = entry;
    for (const ek of Object.keys(e)) {
      if (!VALID_HOST_PROFILE_ENTRY_KEYS.has(ek)) {
        rejects.push(
          `unknown host_profiles["${hostId}"] key "${ek}" (closed entry shape \u2014 only models, enabled)`
        );
      }
    }
    if (e["enabled"] !== void 0 && typeof e["enabled"] !== "boolean") {
      rejects.push(`host_profiles["${hostId}"].enabled must be a boolean (got ${JSON.stringify(e["enabled"])})`);
    }
    if (e["models"] !== void 0) {
      if (!isPlainObject(e["models"])) {
        rejects.push(`host_profiles["${hostId}"].models must be an object { cheap?, mid?, powerful? }`);
      } else {
        const m = e["models"];
        for (const mk of Object.keys(m)) {
          if (!VALID_HOST_PROFILE_MODEL_KEYS.has(mk)) {
            rejects.push(
              `unknown host_profiles["${hostId}"].models key "${mk}" (closed key set \u2014 only cheap, mid, powerful)`
            );
          } else if (typeof m[mk] !== "string" || !m[mk].trim()) {
            rejects.push(`host_profiles["${hostId}"].models.${mk} must be a non-empty string (got ${JSON.stringify(m[mk])})`);
          }
        }
      }
    }
  }
  return rejects;
}
function filterHostProfiles(raw) {
  const out = {};
  for (const [hostId, entry] of Object.entries(raw)) {
    if (validateHostProfiles({ [hostId]: entry }).length === 0) {
      const canonicalHostId = normalizeHostId(hostId);
      if (canonicalHostId) out[canonicalHostId] = entry;
    }
  }
  return out;
}
var KNOWN_HOST_IDS, VALID_HOST_PROFILE_ENTRY_KEYS, VALID_HOST_PROFILE_MODEL_KEYS;
var init_host_profiles_validate = __esm({
  "src/domains/config/host-profiles-validate.ts"() {
    init_host_registry_schema();
    init_kernel();
    init_host_id_namespace();
    KNOWN_HOST_IDS = new Set(HOST_IDS);
    VALID_HOST_PROFILE_ENTRY_KEYS = sealSet(["models", "enabled"], "VALID_HOST_PROFILE_ENTRY_KEYS");
    VALID_HOST_PROFILE_MODEL_KEYS = sealSet(["cheap", "mid", "powerful"], "VALID_HOST_PROFILE_MODEL_KEYS");
  }
});

// src/domains/config/host-registry.ts
function deriveCapabilityRow(row) {
  return row.capabilities;
}
function resultAdapterForFamily(family) {
  return FAMILY_TO_ROW[family]?.result_adapter ?? false;
}
var DERIVED_HOST_CAPABILITY_ROWS, FAMILY_TO_ROW;
var init_host_registry = __esm({
  "src/domains/config/host-registry.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
    DERIVED_HOST_CAPABILITY_ROWS = (() => {
      const out = {};
      for (const id of HOST_IDS) {
        out[id] = deriveCapabilityRow(HOST_REGISTRY_ROWS[id]);
      }
      out["claude"] = out["claude-code-cli"];
      out["codex"] = out["codex-cli"];
      out["pi"] = out["pi-cli"];
      out["antigravity"] = out["antigravity-cli"];
      out["antigravity-2"] = out["antigravity-cli"];
      return out;
    })();
    FAMILY_TO_ROW = (() => {
      const out = {};
      for (const id of HOST_IDS) {
        const row = HOST_REGISTRY_ROWS[id];
        const existing = out[row.family];
        if (!existing || !existing.result_adapter && row.result_adapter) {
          out[row.family] = row;
        }
      }
      return out;
    })();
  }
});

// src/domains/config/host-adapter-contract.ts
var HOST_ADAPTER_OPERATIONS;
var init_host_adapter_contract = __esm({
  "src/domains/config/host-adapter-contract.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
    init_adapter_fallback_ladders();
    HOST_ADAPTER_OPERATIONS = Object.freeze([
      "capabilities",
      "bootstrap",
      "preflight",
      "dispatch",
      "collect",
      "renderCommandSurface",
      "renderPackage",
      "renderPermissionDecision",
      "resolveModelParams",
      "memory"
    ]);
  }
});

// src/domains/state/plugin-install-guard.ts
function assertNotUnderPluginInstall(absPath, pluginInstallRoot) {
  const root = pluginInstallRoot ?? process.env["GUILD_PLUGIN_ROOT"] ?? process.env["CLAUDE_PLUGIN_ROOT"] ?? process.env["CODEX_PLUGIN_ROOT"];
  if (!root) return;
  const resolvedRoot = path5.resolve(root);
  const rel3 = path5.relative(resolvedRoot, path5.resolve(absPath));
  if (rel3 === "" || !rel3.startsWith("..") && !path5.isAbsolute(rel3)) {
    const underOwnDotGuild = rel3 === ".guild" || rel3.startsWith(`.guild${path5.sep}`);
    if (underOwnDotGuild && fs3.existsSync(path5.join(resolvedRoot, ".git"))) return;
    throw new Error(`project-created Guild artifact would be written under plugin install dir: ${absPath}`);
  }
}
var fs3, path5;
var init_plugin_install_guard = __esm({
  "src/domains/state/plugin-install-guard.ts"() {
    fs3 = __toESM(require("node:fs"));
    path5 = __toESM(require("node:path"));
  }
});

// src/domains/state/atomic-write.ts
function atomicWrite(targetPath, content, pluginInstallRoot) {
  writeThroughTemp(targetPath, content, false, pluginInstallRoot);
}
function writeThroughTemp(targetPath, content, durable, pluginInstallRoot) {
  assertNotUnderPluginInstall(targetPath, pluginInstallRoot);
  const dir = path6.dirname(targetPath);
  fs4.mkdirSync(dir, { recursive: true });
  const unique = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const tmpPath = path6.join(dir, `.${path6.basename(targetPath)}.tmp-${unique}`);
  if (durable) {
    const fd = fs4.openSync(tmpPath, "w");
    try {
      fs4.writeFileSync(fd, content, "utf8");
      fs4.fsyncSync(fd);
    } finally {
      fs4.closeSync(fd);
    }
  } else {
    fs4.writeFileSync(tmpPath, content, "utf8");
  }
  try {
    fs4.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs4.unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
}
var fs4, path6, crypto;
var init_atomic_write = __esm({
  "src/domains/state/atomic-write.ts"() {
    fs4 = __toESM(require("fs"));
    path6 = __toESM(require("path"));
    crypto = __toESM(require("crypto"));
    init_plugin_install_guard();
  }
});

// src/domains/state/dependency-graph-schema.ts
var DEPENDENCY_GRAPH_SCHEMA_VERSION, DEPENDENCY_GRAPH_V1_EXAMPLE;
var init_dependency_graph_schema = __esm({
  "src/domains/state/dependency-graph-schema.ts"() {
    init_kernel();
    DEPENDENCY_GRAPH_SCHEMA_VERSION = "guild.dependency_graph.v1";
    DEPENDENCY_GRAPH_V1_EXAMPLE = deepFreeze({
      schema_version: DEPENDENCY_GRAPH_SCHEMA_VERSION,
      nodes: [
        { id: "guild-plugin", path: "plugin" },
        { id: "guild-website", path: "website" },
        { id: "guild-benchmark", path: "benchmark" }
      ],
      edges: [
        { from: "guild-website", to: "guild-plugin", reason: "docs the plugin surface" },
        { from: "guild-benchmark", to: "guild-plugin", reason: "evals the plugin behavior" }
      ]
    });
  }
});

// src/domains/state/storage-roots.ts
function platformStateRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path7.join(local, "Guild", "state") : path7.join(home, "AppData", "Local", "Guild", "state");
  }
  if (platform === "darwin") {
    return path7.join(home, "Library", "Application Support", "Guild", "state");
  }
  const xdg = env.XDG_STATE_HOME;
  return xdg ? path7.join(xdg, GUILD_NAMESPACE) : path7.join(home, ".local", "state", GUILD_NAMESPACE);
}
function platformCacheRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path7.join(local, "Guild", "cache") : path7.join(home, "AppData", "Local", "Guild", "cache");
  }
  if (platform === "darwin") {
    return path7.join(home, "Library", "Caches", "Guild");
  }
  const xdg = env.XDG_CACHE_HOME;
  return xdg ? path7.join(xdg, GUILD_NAMESPACE) : path7.join(home, ".cache", GUILD_NAMESPACE);
}
function guildRootId(activeRoot) {
  const abs = path7.resolve(activeRoot);
  const digest = crypto2.createHash("sha256").update(abs).digest("hex").slice(0, 12);
  const base = path7.basename(abs).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "root";
  return `${base}-${digest}`;
}
function durableGuildDir(activeRoot) {
  return path7.join(activeRoot, ".guild");
}
function resolveStorageRoots(opts) {
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const home = opts.homedir ?? os.homedir();
  const tmp = opts.tmpdir ?? os.tmpdir();
  const activeRoot = path7.resolve(opts.activeRoot);
  const override = (key) => {
    const raw = env[OVERRIDE_KEYS[key]];
    return raw && raw.trim() ? path7.resolve(raw.trim()) : null;
  };
  const state = override("state") ?? platformStateRoot(platform, env, home);
  const cache = override("cache") ?? platformCacheRoot(platform, env, home);
  return {
    durable: durableGuildDir(activeRoot),
    state,
    cache,
    worktrees: override("worktrees") ?? path7.join(cache, "worktrees"),
    temp: override("temp") ?? path7.join(tmp, GUILD_NAMESPACE)
  };
}
var crypto2, os, path7, OVERRIDE_KEYS, GUILD_NAMESPACE;
var init_storage_roots = __esm({
  "src/domains/state/storage-roots.ts"() {
    crypto2 = __toESM(require("node:crypto"));
    os = __toESM(require("node:os"));
    path7 = __toESM(require("node:path"));
    OVERRIDE_KEYS = {
      state: "GUILD_STATE_HOME",
      cache: "GUILD_CACHE_HOME",
      worktrees: "GUILD_WORKTREE_HOME",
      temp: "GUILD_TEMP_HOME"
    };
    GUILD_NAMESPACE = "guild";
  }
});

// src/domains/state/dependency-graph-reader.ts
var init_dependency_graph_reader = __esm({
  "src/domains/state/dependency-graph-reader.ts"() {
    init_dependency_graph_schema();
    init_storage_roots();
  }
});

// src/domains/state/frontmatter.ts
var init_frontmatter = __esm({
  "src/domains/state/frontmatter.ts"() {
    init_kernel();
  }
});

// src/domains/state/guild-root.ts
function resolveGuildRoot(startDir) {
  const resolvedStart = path8.resolve(startDir);
  let current = resolvedStart;
  let nearestGuildDir = null;
  for (; ; ) {
    if (fs5.existsSync(path8.join(current, ".git"))) return current;
    if (nearestGuildDir === null) {
      const guildDir = path8.join(current, ".guild");
      try {
        if (fs5.existsSync(guildDir) && fs5.statSync(guildDir).isDirectory()) nearestGuildDir = current;
      } catch {
      }
    }
    const parent = path8.dirname(current);
    if (parent === current) return nearestGuildDir ?? resolvedStart;
    current = parent;
  }
}
var fs5, path8;
var init_guild_root = __esm({
  "src/domains/state/guild-root.ts"() {
    fs5 = __toESM(require("node:fs"));
    path8 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage-policy.ts
function isUnderDurable(abs, guildDir) {
  const rel3 = path9.relative(path9.resolve(guildDir), path9.resolve(abs));
  return rel3 === "" || !rel3.startsWith("..") && !path9.isAbsolute(rel3);
}
function assertClassPlacement(storageClass, absPath, guildDir) {
  const under = isUnderDurable(absPath, guildDir);
  if (NON_DURABLE_CLASSES.has(storageClass)) {
    if (!under) return;
    throw new StoragePlacementError(
      storageClass,
      absPath,
      `guild storage: a '${storageClass}' artifact may not resolve beneath .guild/ (${absPath}). Rebuildable state belongs in the cache/state/temp root (KTD15).`
    );
  }
  if (!under) {
    throw new StoragePlacementError(
      storageClass,
      absPath,
      `guild storage: a '${storageClass}' artifact must resolve beneath .guild/ (${absPath}). Truth is never written outside the repo (KTD15).`
    );
  }
}
function assertSafeSegments(segments) {
  for (const raw of segments) {
    if (typeof raw !== "string" || raw.trim() === "") {
      throw new Error("guild storage: empty path segment");
    }
    if (path9.isAbsolute(raw) || /^[A-Za-z]:/.test(raw) || raw.startsWith("\\\\")) {
      throw new Error(`guild storage: absolute path segment is refused: ${raw}`);
    }
    if (raw.includes("\0")) {
      throw new Error("guild storage: NUL byte in a path segment");
    }
    for (const part of raw.split(/[\\/]/)) {
      if (part === "..") throw new Error(`guild storage: traversal segment is refused: ${raw}`);
      if (part === ".") throw new Error(`guild storage: dot segment is refused: ${raw}`);
    }
  }
}
var path9, NON_DURABLE_CLASSES, DURABLE_CLASSES, RESOURCE_CLASSES, KTD16_FROZEN_PREFIXES, StoragePlacementError, DURABLE_SUBTREES;
var init_storage_policy = __esm({
  "src/domains/state/storage-policy.ts"() {
    path9 = __toESM(require("node:path"));
    init_kernel();
    NON_DURABLE_CLASSES = sealSet(
      ["runtime", "cache", "managed-resource", "temporary"],
      "NON_DURABLE_CLASSES"
    );
    DURABLE_CLASSES = sealSet(
      ["canonical", "durable-record"],
      "DURABLE_CLASSES"
    );
    RESOURCE_CLASSES = Object.freeze([
      "wiki",
      "knowledge",
      "definitions",
      "run_record",
      "run_artifact",
      "config",
      "work_record",
      "machine_local",
      "project_tool"
    ]);
    KTD16_FROZEN_PREFIXES = deepFreeze([
      "runs",
      "analysis",
      "recommendations"
    ]);
    StoragePlacementError = class extends Error {
      constructor(storageClass, resolvedPath, detail) {
        super(detail);
        this.storageClass = storageClass;
        this.resolvedPath = resolvedPath;
        this.name = "StoragePlacementError";
      }
      storageClass;
      resolvedPath;
    };
    DURABLE_SUBTREES = deepFreeze({
      /** Canonical knowledge (KTD35/KTD70). */
      knowledge: "wiki",
      /**
       * The definition tree root is `.guild/` itself: `agents/`, `skills/` and `teams/`
       * already sit there (KTD20).
       */
      definitionsRoot: "",
      /**
       * `definition("sources", id)` — the one logical name that maps elsewhere, onto
       * the durable sources tree that already exists, so R59 does not invent a third home.
       */
      sources: path9.join("knowledge", "sources"),
      initiatives: "initiatives",
      /** KTD16 freeze. */
      runs: "runs",
      artifacts: "artifacts"
    });
  }
});

// src/domains/state/storage-root-cache.ts
function guildRootCacheBase(roots, rootId) {
  return path10.join(roots.cache, "roots", rootId);
}
var path10;
var init_storage_root_cache = __esm({
  "src/domains/state/storage-root-cache.ts"() {
    path10 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage-indexes.ts
function realRoot(cwd) {
  try {
    return fs6.realpathSync(cwd);
  } catch {
    return cwd;
  }
}
function readStorageLayoutVersion(root) {
  try {
    const doc = JSON.parse(fs6.readFileSync(path11.join(root, ".guild", "storage-layout.json"), "utf8"));
    return typeof doc.storage_layout_version === "number" ? doc.storage_layout_version : null;
  } catch {
    return null;
  }
}
function legacyIndexesDir(root) {
  return path11.join(root, ".guild", "indexes");
}
function knowledgeIndexesDir(root) {
  const v = readStorageLayoutVersion(root);
  if (v === null || v < 2) return legacyIndexesDir(root);
  const real = realRoot(root);
  const roots = resolveStorageRoots({ activeRoot: real });
  const abs = path11.join(guildRootCacheBase(roots, guildRootId(real)), "indexes");
  assertClassPlacement("cache", abs, roots.durable);
  return abs;
}
function knowledgeIndexesReadDir(root, probe = TREE_PROBES) {
  const primary = knowledgeIndexesDir(root);
  const legacy = legacyIndexesDir(root);
  const probes = typeof probe === "string" ? [probe] : probe;
  const has = (dir) => probes.some((n) => fs6.existsSync(path11.join(dir, n)));
  if (primary === legacy || has(primary)) return primary;
  return has(legacy) ? legacy : primary;
}
function independentIndexReadPath(root, ...segments) {
  const primary = path11.join(knowledgeIndexesDir(root), ...segments);
  if (fs6.existsSync(primary)) return primary;
  const legacy = path11.join(legacyIndexesDir(root), ...segments);
  return fs6.existsSync(legacy) ? legacy : primary;
}
var fs6, path11, TREE_PROBES;
var init_storage_indexes = __esm({
  "src/domains/state/storage-indexes.ts"() {
    fs6 = __toESM(require("node:fs"));
    path11 = __toESM(require("node:path"));
    init_storage_policy();
    init_storage_root_cache();
    init_storage_roots();
    TREE_PROBES = [
      "publication",
      "knowledge-graph.json",
      "knowledge-recall.json",
      "knowledge-links.json",
      "knowledge-recall-provenance.json",
      "knowledge-suppressed.json",
      "codebase-map.json",
      "understand-fingerprint.json",
      "understand-partial-graph.json",
      "kstage-fingerprint.json",
      "entry_points.json"
    ];
  }
});

// src/domains/state/guild-discovery.ts
function readJson(file) {
  try {
    return JSON.parse(fs7.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function resolveRepoRootPreferGit(startCwd) {
  let current = path12.resolve(startCwd);
  let firstGuildRoot = null;
  for (; ; ) {
    if (fs7.existsSync(path12.join(current, ".git"))) return current;
    const guildDir = path12.join(current, ".guild");
    if (firstGuildRoot === null && fs7.existsSync(guildDir)) {
      try {
        if (fs7.statSync(guildDir).isDirectory()) firstGuildRoot = current;
      } catch {
      }
    }
    const parent = path12.dirname(current);
    if (parent === current) return firstGuildRoot ?? resolveGuildRoot(startCwd);
    current = parent;
  }
}
function readWorkspaceMode(root) {
  const raw = readJson(path12.join(root, ".guild", "settings.json"));
  if (!raw || typeof raw !== "object") return "auto";
  const workspace = raw["workspace"];
  if (!workspace || typeof workspace !== "object") return "auto";
  const mode = workspace["mode"];
  return mode === "on" || mode === "off" || mode === "auto" ? mode : "auto";
}
function readWorkspaceManifest(root) {
  const raw = readJson(path12.join(root, ".guild", "workspace.json"));
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  if (obj["schema_version"] !== "guild.workspace.v1") return null;
  return raw;
}
function immediateMarkedChildren(root) {
  let entries = [];
  try {
    entries = fs7.readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const children = [];
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const childRoot = path12.join(root, ent.name);
    const hasGit = fs7.existsSync(path12.join(childRoot, ".git"));
    const hasGuild = fs7.existsSync(path12.join(childRoot, ".guild"));
    if (!hasGit && !hasGuild) continue;
    children.push({
      name: ent.name,
      path: ent.name,
      kind: hasGuild ? "sub-guild" : "sub-project",
      has_wiki: fs7.existsSync(path12.join(childRoot, ".guild", "wiki")),
      has_indexes: fs7.existsSync(knowledgeIndexesReadDir(childRoot, ""))
    });
  }
  return children;
}
function isRegisteredChildOfParentWorkspace(root) {
  return findParentWorkspace(root) !== null;
}
function isWorkspaceRoot(root) {
  const mode = readWorkspaceMode(root);
  if (mode === "on") return true;
  if (mode === "off") return false;
  const manifest = readWorkspaceManifest(root);
  if (manifest?.is_workspace === true) return true;
  if (isRegisteredChildOfParentWorkspace(root)) return false;
  return immediateMarkedChildren(root).length > 0;
}
function findParentWorkspace(activeRoot) {
  const parent = path12.dirname(activeRoot);
  if (parent === activeRoot) return null;
  const activeResolved = path12.resolve(activeRoot);
  const manifest = readWorkspaceManifest(parent);
  if (manifest?.is_workspace && Array.isArray(manifest.sub_guilds)) {
    for (const entry of manifest.sub_guilds) {
      if (typeof entry.name !== "string" || typeof entry.path !== "string") continue;
      const childRoot = path12.resolve(parent, entry.path);
      if (childRoot === activeResolved) return { root: parent, entry };
    }
    return null;
  }
  try {
    if (!fs7.lstatSync(activeResolved).isDirectory()) return null;
  } catch {
    return null;
  }
  const hasGit = fs7.existsSync(path12.join(activeRoot, ".git"));
  const hasGuild = fs7.existsSync(path12.join(activeRoot, ".guild"));
  if (!hasGit && !hasGuild) return null;
  const name = path12.basename(activeResolved);
  return {
    root: parent,
    entry: {
      name,
      path: name,
      kind: hasGuild ? "sub-guild" : "sub-project",
      has_wiki: fs7.existsSync(path12.join(activeRoot, ".guild", "wiki")),
      has_indexes: fs7.existsSync(knowledgeIndexesReadDir(activeRoot, ""))
    }
  };
}
function canonicalMemory(activeRoot) {
  return {
    wiki: path12.join(activeRoot, ".guild", "wiki"),
    raw: path12.join(activeRoot, ".guild", "raw"),
    indexes: knowledgeIndexesDir(activeRoot),
    indexSqlite: path12.join(activeRoot, ".guild", "index.sqlite")
  };
}
function discoverGuild(startCwd) {
  const activeRoot = resolveRepoRootPreferGit(startCwd);
  const parentWorkspace = findParentWorkspace(activeRoot);
  const level = isWorkspaceRoot(activeRoot) ? "workspace" : "project";
  return {
    startCwd: path12.resolve(startCwd),
    activeRoot,
    guildDir: path12.join(activeRoot, ".guild"),
    level,
    workspaceRoot: level === "workspace" ? activeRoot : parentWorkspace?.root ?? null,
    registeredName: parentWorkspace?.entry.name ?? null,
    federationDepth: level === "workspace" ? 0 : parentWorkspace ? 1 : 0,
    canonicalMemory: canonicalMemory(activeRoot)
  };
}
var fs7, path12;
var init_guild_discovery = __esm({
  "src/domains/state/guild-discovery.ts"() {
    fs7 = __toESM(require("node:fs"));
    path12 = __toESM(require("node:path"));
    init_guild_root();
    init_storage_indexes();
  }
});

// src/domains/state/snapshot-digest.ts
var init_snapshot_digest = __esm({
  "src/domains/state/snapshot-digest.ts"() {
  }
});

// src/domains/state/lane-run-paths.ts
var LANE_SHARED_RUN_FILES;
var init_lane_run_paths = __esm({
  "src/domains/state/lane-run-paths.ts"() {
    LANE_SHARED_RUN_FILES = Object.freeze(["assumptions.md"]);
  }
});

// src/domains/state/storage-artifact-registry.ts
var STORAGE_ARTIFACT_REGISTRY, BY_ID;
var init_storage_artifact_registry = __esm({
  "src/domains/state/storage-artifact-registry.ts"() {
    init_kernel();
    init_storage_policy();
    STORAGE_ARTIFACT_REGISTRY = deepFreeze([
      // ── canonical: the knowledge a user would mourn ───────────────────────────
      {
        id: "root-identity",
        storageClass: "canonical",
        resourceClass: "config",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/guild.yaml \u2014 root identity (workspace or project)."
      },
      {
        id: "project-config",
        storageClass: "canonical",
        resourceClass: "config",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/config/{project,workspace}.json, .guild/settings.json, .guild/workspace.json and .guild/workspace/** \u2014 policy-only durable config; host/model identity is refused here (KTD22)."
      },
      {
        id: "wiki-page",
        storageClass: "canonical",
        resourceClass: "wiki",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/wiki/** \u2014 synthesized knowledge, decisions, standards, glossary."
      },
      {
        id: "definition-agent",
        storageClass: "canonical",
        resourceClass: "definitions",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/agents/*.md \u2014 minted specialist profiles (KTD20); never overwritten by feedstock."
      },
      {
        id: "definition-skill",
        storageClass: "canonical",
        resourceClass: "definitions",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/skills/<name>/SKILL.md \u2014 project-authored skills (KTD20)."
      },
      {
        id: "definition-source",
        storageClass: "durable-record",
        resourceClass: "knowledge",
        scope: "project",
        shareable: false,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: 'definition("sources", <id>) \u2014 ingested blobs kept as durable sources (KTD47/R59). Replaces the retired raw sources tree.'
      },
      {
        id: "definition-tool",
        storageClass: "canonical",
        resourceClass: "definitions",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/tools/<name>/** \u2014 project tools: execution manifest and the person-written approval.json."
      },
      {
        id: "knowledge-candidate",
        storageClass: "durable-record",
        resourceClass: "knowledge",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/knowledge/candidates/** \u2014 staged wiki candidates a lane writes and the lead promotes (KTD35)."
      },
      {
        id: "memory-record",
        storageClass: "durable-record",
        resourceClass: "knowledge",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "permanent" },
        cleanupOwner: "never",
        description: ".guild/memory/{summaries,lessons}/** \u2014 run summaries and lessons; aged into memory/_archive/."
      },
      {
        id: "initiative-record",
        storageClass: "durable-record",
        resourceClass: "work_record",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/initiatives/{active,archived}/** \u2014 durable work records."
      },
      {
        id: "run-record",
        storageClass: "durable-record",
        resourceClass: "run_record",
        scope: "project",
        shareable: true,
        rebuildable: false,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/runs/<run-id>/** except capability/** \u2014 the KTD16 frozen run record the benchmark reads: events (logs/v1.4-events.jsonl), state, ledger, provenance, close and disposition records."
      },
      {
        id: "run-artifact",
        storageClass: "durable-record",
        resourceClass: "run_artifact",
        scope: "project",
        shareable: true,
        rebuildable: true,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/runs/<run-id>/capability/** and .guild/context/<run-id>/** \u2014 capability evidence and context bundles assembled for a run (context-manager's declared write paths)."
      },
      {
        id: "analysis-artifact",
        storageClass: "durable-record",
        resourceClass: "work_record",
        scope: "project",
        shareable: true,
        rebuildable: true,
        retention: { kind: "until-archive" },
        cleanupOwner: "initiative-archive",
        description: ".guild/analysis/** and .guild/recommendations/** \u2014 KTD16 producer outputs."
      },
      // ── runtime: needed while something runs, not truth afterwards ────────────
      {
        id: "layout-journal",
        storageClass: "runtime",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: false,
        retention: { kind: "ttl", ttl_hours: 24 * 30 },
        cleanupOwner: "cache-gc",
        description: "<state>/roots/<root-id>/journal/** \u2014 the layout-upgrade journal, deliberately OUTSIDE .guild (KTD23; T07 writes it)."
      },
      {
        id: "evolve-compact-history",
        storageClass: "runtime",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: false,
        retention: { kind: "ttl", ttl_hours: 24 * 90 },
        cleanupOwner: "cache-gc",
        description: "<state>/roots/<root-id>/evolve-history/<key>.json \u2014 guild.evolve_history.v1: the inverse span + before/after hash of each applied evolve delta. Replaces the retired per-version snapshot tree (KTD48/R60); NOT run-scoped, because rollback must work in a later session."
      },
      {
        id: "run-lease",
        storageClass: "runtime",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: false,
        retention: { kind: "run-scoped" },
        cleanupOwner: "run-close",
        description: "<state>/roots/<root-id>/runs/<run-id>/** \u2014 leases and live execution state."
      },
      // ── cache: derived, rebuildable, off the repo ─────────────────────────────
      {
        id: "codebase-map",
        storageClass: "cache",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 * 14 },
        cleanupOwner: "cache-gc",
        description: "CodebaseMap cheap-scan output \u2014 rebuildable by learn-map."
      },
      {
        id: "knowledge-graph",
        storageClass: "cache",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 * 30 },
        cleanupOwner: "cache-gc",
        description: "KnowledgeGraph + knowledge-links recall projection \u2014 rebuildable by learn-graph."
      },
      {
        id: "model-catalog",
        storageClass: "cache",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 * 7 },
        cleanupOwner: "cache-gc",
        description: "Provider/model catalog \u2014 refetched on miss; never durable truth (KTD22)."
      },
      // ── managed resources: things with an owner and a reaper ──────────────────
      {
        id: "lane-worktree",
        storageClass: "managed-resource",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "run-scoped" },
        cleanupOwner: "resource-reaper",
        description: "<worktrees>/<root-id>/<run-id>/<lane-id> \u2014 managed lane worktree; dirty trees are preserved."
      },
      // ── temporary: scratch, deleted on close ──────────────────────────────────
      {
        id: "run-scratch",
        storageClass: "temporary",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "run-scoped" },
        cleanupOwner: "run-close",
        description: "temporary(<run-id>) \u2014 research/experiment working files (KTD34/R51). Never a durable tree; deleted by closeRun."
      },
      {
        id: "session-scratch",
        storageClass: "temporary",
        resourceClass: "machine_local",
        scope: "local",
        shareable: false,
        rebuildable: true,
        retention: { kind: "ttl", ttl_hours: 24 },
        cleanupOwner: "scratch-janitor",
        description: "temporary() with no run \u2014 swept by the 24h janitor after a crash or reboot."
      }
    ]);
    BY_ID = new Map(STORAGE_ARTIFACT_REGISTRY.map((p) => [p.id, p]));
  }
});

// src/domains/state/storage-fs.ts
function lstatSafe(p) {
  try {
    return fs8.lstatSync(p);
  } catch {
    return null;
  }
}
function readdirSafe(dir) {
  try {
    return fs8.readdirSync(dir);
  } catch {
    return [];
  }
}
function resolveContainedRealDir(abs, root) {
  const st = lstatSafe(abs);
  if (!st || !st.isDirectory() || st.isSymbolicLink()) return null;
  let real;
  let realRoot2;
  try {
    real = fs8.realpathSync(abs);
    realRoot2 = fs8.realpathSync(root);
  } catch {
    return null;
  }
  const rel3 = path13.relative(realRoot2, real);
  if (rel3 === "" || rel3.startsWith("..") || path13.isAbsolute(rel3)) return null;
  return real;
}
function isContainedRealDir(abs, root) {
  return resolveContainedRealDir(abs, root) !== null;
}
function removeContainedTree(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return null;
  fs8.rmSync(real, { recursive: true, force: true });
  return real;
}
function removeContainedEmptyDir(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return false;
  try {
    fs8.rmdirSync(real);
    return true;
  } catch {
    return false;
  }
}
var fs8, path13;
var init_storage_fs = __esm({
  "src/domains/state/storage-fs.ts"() {
    fs8 = __toESM(require("node:fs"));
    path13 = __toESM(require("node:path"));
  }
});

// src/domains/state/storage-layout.ts
function scopedPaths(guildDir, _scope, configFile) {
  const durable = (cls, ...segments) => {
    const parts = segments.filter((s) => s !== "");
    assertSafeSegments(parts);
    const abs = path14.join(guildDir, ...parts);
    assertClassPlacement(cls, abs, guildDir);
    return abs;
  };
  return {
    config: () => durable("canonical", configFile),
    knowledge: (...segments) => durable("canonical", DURABLE_SUBTREES.knowledge, ...segments),
    definitions: (...segments) => {
      assertSafeSegments(segments);
      const parts = segments.flatMap((seg) => seg.split(/[\\/]+/)).filter((p) => p !== "");
      const [head, ...rest] = parts;
      if (head === "sources") return durable("durable-record", DURABLE_SUBTREES.sources, ...rest);
      return durable("canonical", DURABLE_SUBTREES.definitionsRoot, ...parts);
    },
    initiative: (status, id) => durable("durable-record", DURABLE_SUBTREES.initiatives, status, id),
    runRecord: (runId, ...segments) => durable("durable-record", DURABLE_SUBTREES.runs, runId, ...segments),
    artifact: (...segments) => durable("durable-record", DURABLE_SUBTREES.artifacts, ...segments)
  };
}
function detectProfile(cwd, activeRoot) {
  const d = discoverGuild(cwd);
  if (d.level === "workspace") {
    const own = path14.join(activeRoot, ".guild", DURABLE_SUBTREES.knowledge);
    return fs9.existsSync(own) ? "hybrid" : "workspace-only";
  }
  return d.workspaceRoot ? "child" : "standalone";
}
function createGuildStorage(cwd = process.cwd(), opts = {}) {
  const activeRoot = path14.resolve(opts.activeRoot ?? discoverGuild(cwd).activeRoot);
  const roots = resolveStorageRoots({
    activeRoot,
    platform: opts.platform,
    env: opts.env,
    homedir: opts.homedir,
    tmpdir: opts.tmpdir
  });
  const guildDir = roots.durable;
  const rootId = guildRootId(activeRoot);
  const profile = opts.profile ?? detectProfile(cwd, activeRoot);
  const external = (cls, base, ...segments) => {
    assertSafeSegments(segments);
    const abs = path14.join(base, ...segments);
    assertClassPlacement(cls, abs, guildDir);
    return abs;
  };
  const project = profile === "workspace-only" ? void 0 : scopedPaths(guildDir, "project", POLICY_CONFIG_FILES.project);
  const workspace = profile === "workspace-only" || profile === "hybrid" ? scopedPaths(guildDir, "workspace", POLICY_CONFIG_FILES.workspace) : void 0;
  const activeScope = project ?? workspace;
  const runtimeBase = path14.join(roots.state, "roots", rootId);
  const cacheBase = guildRootCacheBase(roots, rootId);
  const tempBase = path14.join(roots.temp, rootId);
  const storage = {
    activeRoot,
    rootId,
    profile,
    root: roots,
    project,
    workspace,
    definition: (...segments) => activeScope.definitions(...segments),
    runtime: (...segments) => external("runtime", runtimeBase, ...segments),
    cache: (...segments) => external("cache", cacheBase, ...segments),
    worktree: (runId, laneId) => {
      assertSafeSegments([runId, laneId]);
      return external("managed-resource", roots.worktrees, rootId, runId, laneId);
    },
    temporary: (runId, ...segments) => {
      if (runId === void 0) return external("temporary", tempBase, "session", ...segments);
      assertSafeSegments([runId]);
      return external("temporary", tempBase, "runs", runId, ...segments);
    },
    ensureDir(absPath) {
      fs9.mkdirSync(absPath, { recursive: true });
      return absPath;
    },
    closeRun(runId) {
      assertSafeSegments([runId]);
      const removed = [];
      const preserved = [];
      for (const [dir, owningRoot] of [
        [storage.temporary(runId), tempBase],
        [external("runtime", runtimeBase, "runs", runId), runtimeBase]
      ]) {
        const gone = removeContainedTree(dir, owningRoot);
        if (gone) removed.push(dir);
      }
      const worktreeRoot = path14.join(roots.worktrees, rootId);
      const runWorktrees = path14.join(worktreeRoot, runId);
      if (isContainedRealDir(runWorktrees, worktreeRoot)) {
        for (const lane of readdirSafe(runWorktrees)) {
          const laneDir = path14.join(runWorktrees, lane);
          if (!isContainedRealDir(laneDir, runWorktrees)) {
            preserved.push({ path: laneDir, reason: "not a real directory Guild owns (symlink or special file)" });
            continue;
          }
          if (readdirSafe(laneDir).length > 0) {
            preserved.push({
              path: laneDir,
              reason: "non-empty managed worktree \u2014 reclaimed by the resource reaper, never by close"
            });
            continue;
          }
          if (removeContainedEmptyDir(laneDir, runWorktrees)) removed.push(laneDir);
          else preserved.push({ path: laneDir, reason: "became non-empty during close" });
        }
        removeContainedEmptyDir(runWorktrees, worktreeRoot);
      }
      return { runId, removed, preserved };
    }
  };
  return storage;
}
function hostCapabilityCacheDir(cwd, hostId) {
  const storage = createGuildStorage(realRoot(cwd));
  return hostId === void 0 ? storage.cache("hosts") : storage.cache("hosts", hostId);
}
var fs9, path14, POLICY_CONFIG_FILES;
var init_storage_layout = __esm({
  "src/domains/state/storage-layout.ts"() {
    fs9 = __toESM(require("node:fs"));
    path14 = __toESM(require("node:path"));
    init_guild_discovery();
    init_storage_indexes();
    init_storage_fs();
    init_storage_policy();
    init_storage_root_cache();
    init_storage_roots();
    POLICY_CONFIG_FILES = Object.freeze({
      project: "config/project.json",
      workspace: "config/workspace.json"
    });
  }
});

// src/domains/state/storage-janitor.ts
var init_storage_janitor = __esm({
  "src/domains/state/storage-janitor.ts"() {
    init_storage_layout();
    init_storage_fs();
  }
});

// src/domains/state/layout-activation.ts
var LAYOUT_3_ACTIVATION;
var init_layout_activation = __esm({
  "src/domains/state/layout-activation.ts"() {
    init_storage_indexes();
    LAYOUT_3_ACTIVATION = Object.freeze({ layout: 3, released: true });
  }
});

// src/domains/state/upgrade-glossary.ts
var GLOSSARY_FEEDSTOCK;
var init_upgrade_glossary = __esm({
  "src/domains/state/upgrade-glossary.ts"() {
    GLOSSARY_FEEDSTOCK = `---
schema_version: guild.glossary.v1
title: Glossary
description: Guild operating terms. Add this project's own terms below; Guild never overwrites this file.
---

# Glossary

Terms the Guild machinery uses. The context-manager attaches matching entries to a
specialist bundle on demand \u2014 this file is never loaded whole into the always-on
prefix (KTD70).

## Guild terms

- **root** \u2014 a directory with a \`.guild/\` tree. Guild has exactly two levels: an
  umbrella workspace root and its immediate project roots.
- **durable** \u2014 content under \`.guild/\` that you would lose by deleting it. Caches,
  scratch and runtime state are NOT durable and live off the repo.
- **run** \u2014 one lifecycle execution, recorded under \`.guild/runs/<run-id>/\`.
- **lane** \u2014 one specialist's slice of a plan, dispatched as its own task cell.
- **handoff** \u2014 the compact envelope a specialist returns. The parent reads the
  envelope, never the specialist's transcript.
- **tier** \u2014 \`cheap\` | \`mid\` | \`powerful\`. A selector, never a model name; the
  host adapter maps a tier to a model at dispatch.
- **session binding** \u2014 the host and models resolved for ONE run. Session state,
  never durable config.
- **harvest** \u2014 the automatic capture of a decision into this root's wiki. The
  only unattended writer there is; everything else goes through a human.
- **class** \u2014 which of the five graphs a run follows: \`product\`, \`research\`,
  \`debug\`, \`ops\`, \`init\`. Bound once at intake, by a typed verb, or by
  \`--class=\`.
- **cursor** \u2014 where a run currently sits on its class graph. Read on crash resume.
- **working set** \u2014 the small card a phase reads first: pinned decision ids, open
  questions, and a fingerprint that says whether any of it can have changed.
- **lane bundle** \u2014 the \u22641200-token citation list a parent sees. Parents get
  citations; only the specialist reads the sources.
- **recall** \u2014 looking something up before doing it. Cheap and mandatory; research
  is what happens when recall misses.
- **redirect** \u2014 an operator correction that made the orchestrator change course.
  Three on the same agent and topic in one run fire a harvest.
- **layout version** \u2014 the integer in \`.guild/storage-layout.json\` saying which
  storage layout this root is on. Guild upgrades a root on activation.

## Project terms

Add yours here. This file is yours once it exists.
`;
  }
});

// src/domains/state/upgrade-journal.ts
var LOCK_STALE_MS;
var init_upgrade_journal = __esm({
  "src/domains/state/upgrade-journal.ts"() {
    LOCK_STALE_MS = 15 * 60 * 1e3;
  }
});

// src/domains/state/layout-v3.ts
function classifyV3Entry(name) {
  return Object.prototype.hasOwnProperty.call(LAYOUT_V3_TABLE, name) ? LAYOUT_V3_TABLE[name] : null;
}
function unknownV3Entries(guildDir, known = []) {
  let names = [];
  try {
    names = fs10.readdirSync(guildDir);
  } catch {
    return [];
  }
  return names.filter((n) => !n.startsWith(".") && !known.includes(n) && classifyV3Entry(n) === null).sort();
}
function wikiTypeMapPath(guildDir) {
  return path15.join(guildDir, "config", "wiki-types.json");
}
function readWikiTypeMap(guildDir) {
  try {
    const doc = JSON.parse(fs10.readFileSync(wikiTypeMapPath(guildDir), "utf8"));
    return Array.isArray(doc.folders) ? doc.folders.filter((f) => typeof f === "string") : [];
  } catch {
    return [];
  }
}
function unmappedWikiDirs(guildDir) {
  const wiki = path15.join(guildDir, "wiki");
  let entries = [];
  try {
    entries = fs10.readdirSync(wiki, { withFileTypes: true });
  } catch {
    return [];
  }
  const recorded = new Set(readWikiTypeMap(guildDir));
  return entries.filter((e) => e.isDirectory() && !e.name.startsWith(".") && !STANDARD_WIKI_DIRS.includes(e.name) && !recorded.has(e.name)).map((e) => e.name).sort();
}
var fs10, path15, LAYOUT_V3_TABLE, STANDARD_WIKI_DIRS, WIKI_TYPE_MAP_SCHEMA;
var init_layout_v3 = __esm({
  "src/domains/state/layout-v3.ts"() {
    fs10 = __toESM(require("node:fs"));
    path15 = __toESM(require("node:path"));
    init_kernel();
    LAYOUT_V3_TABLE = deepFreeze({
      "guild.yaml": "durable",
      "storage-layout.json": "durable",
      "settings.json": "durable",
      "adoption-manifest.json": "durable",
      config: "durable",
      agents: "durable",
      skills: "durable",
      tools: "durable",
      teams: "durable",
      team: "durable",
      graphs: "durable",
      components: "durable",
      wiki: "durable",
      memory: "durable",
      knowledge: "durable",
      programs: "durable",
      initiatives: "durable",
      runs: "durable",
      spec: "durable",
      plan: "durable",
      prd: "durable",
      context: "durable",
      reflections: "durable",
      evolve: "durable",
      artifacts: "durable",
      raw: "durable",
      feedback: "durable",
      init: "durable",
      indexes: "derived",
      "index.sqlite": "derived",
      hosts: "derived",
      "current-run-id": "derived",
      analysis: "frozen",
      recommendations: "frozen",
      loops: "retired",
      workflows: "retired",
      "workspace.json": "workspace",
      workspace: "workspace",
      "workspace-knowledge": "workspace"
    });
    STANDARD_WIKI_DIRS = deepFreeze([
      "context",
      "standards",
      "products",
      "entities",
      "concepts",
      "decisions",
      "sources",
      "_archive"
    ]);
    WIKI_TYPE_MAP_SCHEMA = "guild.wiki_types.v1";
  }
});

// src/domains/state/upgrade-steps-v3.ts
function rel(ctx, abs) {
  return path16.relative(ctx.root, abs).split(path16.sep).join("/");
}
function readIfFile(abs) {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs11.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function liveHome(ctx, name) {
  if (name === "indexes") return knowledgeIndexesDir(ctx.root);
  if (name === "hosts") return ctx.storage.cache("hosts");
  return null;
}
function hasEntries(dir) {
  return readdirSafe(dir).length > 0;
}
function copyMissing(src, dest) {
  for (const name of readdirSafe(src)) {
    const from = path16.join(src, name);
    const to = path16.join(dest, name);
    const st = lstatSafe(from);
    if (!st) continue;
    if (st.isDirectory()) copyMissing(from, to);
    else if (st.isFile() && !lstatSafe(to)) {
      fs11.mkdirSync(path16.dirname(to), { recursive: true });
      fs11.copyFileSync(from, to);
    }
  }
}
function isRecallStub(text) {
  try {
    const doc = JSON.parse(text);
    if (doc === null || typeof doc !== "object" || Array.isArray(doc)) return false;
    const scalar = /* @__PURE__ */ new Set(["schema_version", "generated_by", "generated_at", "updated_at"]);
    return Object.entries(doc).every(
      ([k, v]) => scalar.has(k) || Array.isArray(v) && v.length === 0 || v !== null && typeof v === "object" && Object.keys(v).length === 0
    );
  } catch {
    return false;
  }
}
function layoutV3Violations(guildDir, policyBlockNames = []) {
  const errors = [];
  for (const name of ["indexes", "index.sqlite", "hosts", "current-run-id", "runs/current-run-id"]) {
    if (lstatSafe(path16.join(guildDir, name))) errors.push(`.guild/${name} is derived and still present`);
  }
  for (const name of ["loops", "workflows", LEGACY_VERSION_TREE]) {
    if (lstatSafe(path16.join(guildDir, name))) errors.push(`.guild/${name}/ is retired and still present`);
  }
  if (!lstatSafe(path16.join(guildDir, "tools"))?.isDirectory()) errors.push(".guild/tools/ is missing");
  for (const d of unmappedWikiDirs(guildDir)) errors.push(`wiki/${d}/ is neither a standard type folder nor in the type map`);
  if (policyBlockNames.length > 0) {
    let doc = {};
    try {
      doc = JSON.parse(fs11.readFileSync(path16.join(guildDir, "settings.json"), "utf8"));
    } catch {
      doc = {};
    }
    for (const k of policyBlockNames) if (!(k in doc)) errors.push(`settings.json has no ${k} block`);
  }
  return errors;
}
var fs11, path16, unknownReport, LEGACY_LEFTOVERS_STEP, legacyIndexLeftovers, scaffoldPrune, RUN_SENTINELS, runIndex, toolsDir, wikiTypes, policyBlocks, validate, V3_STEPS;
var init_upgrade_steps_v3 = __esm({
  "src/domains/state/upgrade-steps-v3.ts"() {
    fs11 = __toESM(require("node:fs"));
    path16 = __toESM(require("node:path"));
    init_storage_indexes();
    init_storage_fs();
    init_layout_v3();
    init_upgrade_steps();
    unknownReport = {
      id: "v3-unknown-report",
      cls: "report",
      layout: 3,
      source: "layout 3 table",
      affects: [],
      apply(ctx) {
        const notes = [];
        const unknown = unknownV3Entries(ctx.guildDir, [LEGACY_VERSION_TREE]);
        if (unknown.length > 0) notes.push(`unclassified (operator classifies; never moved): ${unknown.join(", ")}`);
        return { status: "skipped", detail: notes.length > 0 ? notes.join("; ") : "every entry is in the layout 3 table", paths: [] };
      }
    };
    LEGACY_LEFTOVERS_STEP = "v3-legacy-index-leftovers";
    legacyIndexLeftovers = {
      id: LEGACY_LEFTOVERS_STEP,
      cls: "safe-local",
      layout: 3,
      source: "layout 3 table (caches-out targets on a root stamped 2)",
      affects: [],
      apply(ctx) {
        const found = [];
        for (const name of ["indexes", "index.sqlite", "hosts"]) {
          const abs = path16.join(ctx.guildDir, name);
          if (!lstatSafe(abs)) continue;
          const home = liveHome(ctx, name);
          found.push({ name, abs, home, live: home === null || hasEntries(home) });
        }
        if (found.length === 0) return { status: "skipped", detail: "no index, sqlite or hosts copy left under .guild", paths: [] };
        const describe2 = found.map((f) => `.guild/${f.name} (${f.home === null ? "retired" : f.live ? "cache root holds the live data" : "moved to the cache root first"})`).join(", ");
        const paths = found.map((f) => rel(ctx, f.abs));
        if (ctx.dryRun) return { status: "completed", detail: `would remove after confirmation: ${describe2}`, paths };
        if (!(ctx.confirmed ?? []).includes(LEGACY_LEFTOVERS_STEP)) {
          return {
            status: "blocked_confirm",
            detail: `derived copies still under .guild: ${describe2}`,
            paths,
            question: `${LEGACY_LEFTOVERS_STEP} will remove ${describe2}. These are rebuildable caches. Confirm with: guild config migrate --mode=migrate --confirm=${LEGACY_LEFTOVERS_STEP}`
          };
        }
        for (const f of found) {
          const st = lstatSafe(f.abs);
          if (st?.isDirectory()) {
            if (f.home !== null && !f.live) copyMissing(f.abs, f.home);
            removeContainedTree(f.abs, ctx.guildDir);
          } else {
            fs11.rmSync(f.abs, { force: true });
          }
        }
        return { status: "completed", detail: `removed ${describe2}`, paths };
      }
    };
    scaffoldPrune = {
      id: "v3-scaffold-prune",
      cls: "safe-local",
      layout: 3,
      source: "layout 3 table",
      affects: [],
      apply(ctx) {
        const removed = [];
        const kept = [];
        for (const sub of [["knowledge", "graph"], ["knowledge", "indexes"]]) {
          const abs = path16.join(ctx.guildDir, ...sub);
          if (!isContainedRealDir(abs, ctx.guildDir)) continue;
          if (readdirSafe(abs).length > 0) {
            kept.push(`${rel(ctx, abs)} (not empty)`);
            continue;
          }
          if (!ctx.dryRun) removeContainedEmptyDir(abs, ctx.guildDir);
          removed.push(rel(ctx, abs));
        }
        const recall = path16.join(ctx.guildDir, "memory", "recall-index.json");
        const text = readIfFile(recall);
        if (text !== null) {
          if (isRecallStub(text)) {
            if (!ctx.dryRun) fs11.rmSync(recall, { force: true });
            removed.push(rel(ctx, recall));
          } else kept.push(`${rel(ctx, recall)} (edited)`);
        }
        if (removed.length === 0) {
          return { status: "skipped", detail: kept.length > 0 ? `kept: ${kept.join(", ")}` : "no init stub left", paths: [] };
        }
        return { status: "completed", detail: `${ctx.dryRun ? "would remove" : "removed"} ${removed.join(", ")}${kept.length > 0 ? `; kept ${kept.join(", ")}` : ""}`, paths: removed };
      }
    };
    RUN_SENTINELS = Object.freeze(["current-run-id", "runs/current-run-id"]);
    runIndex = {
      id: "v3-run-index",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (runs/)",
      affects: [".guild/current-run-id", ".guild/runs/current-run-id"],
      apply(ctx) {
        const sentinels = RUN_SENTINELS.map((r) => path16.join(ctx.guildDir, r)).filter((abs) => lstatSafe(abs)?.isFile());
        const provider = ctx.runIndex;
        const pending = provider ? provider.pending(ctx.root) : [];
        if (sentinels.length === 0 && pending.length === 0) {
          return { status: "skipped", detail: provider ? "run index matches the run files; no sentinel" : "no run index provider; no sentinel", paths: [] };
        }
        const paths = sentinels.map((abs) => rel(ctx, abs));
        if (ctx.dryRun) {
          return { status: "completed", detail: `would index ${pending.length} run(s) and remove ${sentinels.length} sentinel(s)`, paths };
        }
        const result = provider ? provider.rebuild(ctx.root) : { written: [], legacy: [] };
        for (const abs of sentinels) fs11.rmSync(abs, { force: true });
        return {
          status: "completed",
          detail: `indexed ${result.written.length} run(s), ${result.legacy.length} record-less run(s) classed legacy, removed ${sentinels.length} sentinel(s); run files not rewritten`,
          paths
        };
      }
    };
    toolsDir = {
      id: "v3-tools-dir",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (tools/)",
      affects: [".guild/tools"],
      apply(ctx) {
        const abs = path16.join(ctx.guildDir, "tools");
        if (lstatSafe(abs)?.isDirectory()) return { status: "skipped", detail: "tools/ exists", paths: [] };
        if (!ctx.dryRun) fs11.mkdirSync(abs, { recursive: true });
        return { status: "completed", detail: ctx.dryRun ? "would create tools/" : "created tools/", paths: [rel(ctx, abs)] };
      }
    };
    wikiTypes = {
      id: "v3-wiki-types",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (wiki/)",
      affects: [".guild/config/wiki-types.json"],
      apply(ctx) {
        const missing = unmappedWikiDirs(ctx.guildDir);
        if (missing.length === 0) return { status: "skipped", detail: "every wiki folder is a standard type or recorded", paths: [] };
        const file = wikiTypeMapPath(ctx.guildDir);
        const folders = [.../* @__PURE__ */ new Set([...readWikiTypeMap(ctx.guildDir), ...missing])].sort();
        if (!ctx.dryRun) {
          fs11.mkdirSync(path16.dirname(file), { recursive: true });
          fs11.writeFileSync(file, `${JSON.stringify({ schema_version: WIKI_TYPE_MAP_SCHEMA, folders }, null, 2)}
`, "utf8");
        }
        return { status: "completed", detail: `${ctx.dryRun ? "would record" : "recorded"} wiki folder(s) ${missing.join(", ")} in the type map; nothing moved`, paths: [rel(ctx, file)] };
      }
    };
    policyBlocks = {
      id: "v3-policy-blocks",
      cls: "durable",
      layout: 3,
      source: "layout 3 table (settings.json)",
      affects: [".guild/settings.json"],
      apply(ctx) {
        const blocks = ctx.policyBlocks;
        if (!blocks || Object.keys(blocks).length === 0) return { status: "skipped", detail: "no policy defaults provided", paths: [] };
        const file = path16.join(ctx.guildDir, "settings.json");
        const text = readIfFile(file);
        let doc = {};
        if (text !== null) {
          try {
            const parsed = JSON.parse(text);
            if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
            doc = parsed;
          } catch (e) {
            return { status: "failed", detail: `settings.json does not parse as an object: ${e.message}`, paths: [rel(ctx, file)] };
          }
        }
        const added = Object.keys(blocks).filter((k) => !(k in doc));
        if (added.length === 0) return { status: "skipped", detail: `policy blocks present: ${Object.keys(blocks).join(", ")}`, paths: [] };
        if (!ctx.dryRun) {
          const next = { ...doc };
          for (const k of added) next[k] = blocks[k];
          fs11.writeFileSync(file, `${JSON.stringify(next, null, 2)}
`, "utf8");
        }
        return { status: "completed", detail: `${ctx.dryRun ? "would add" : "added"} policy block(s) ${added.join(", ")} with defaults`, paths: [rel(ctx, file)] };
      }
    };
    validate = {
      id: "v3-validate",
      cls: "gate",
      layout: 3,
      source: "layout 3 table",
      affects: [],
      apply(ctx) {
        if (ctx.dryRun) return { status: "skipped", detail: "checks the tree against the layout 3 table on migrate", paths: [] };
        const errors = layoutV3Violations(ctx.guildDir, Object.keys(ctx.policyBlocks ?? {}));
        if (errors.length > 0) return { status: "failed", detail: errors.join("; "), paths: [] };
        return { status: "skipped", detail: "every path matches the layout 3 table", paths: [] };
      }
    };
    V3_STEPS = Object.freeze([
      unknownReport,
      legacyIndexLeftovers,
      scaffoldPrune,
      runIndex,
      toolsDir,
      wikiTypes,
      policyBlocks,
      validate
    ]);
  }
});

// src/domains/state/upgrade-steps.ts
function classifyPath(relToGuild) {
  const rel3 = relToGuild.split(path17.sep).join("/");
  return DERIVED_PATTERNS.some((re) => re.test(rel3)) ? "derived" : "durable";
}
function rel2(ctx, abs) {
  return path17.relative(ctx.root, abs).split(path17.sep).join("/");
}
function knowledgeDir(ctx, ...segments) {
  const scope = ctx.storage.project ?? ctx.storage.workspace;
  if (!scope) throw new Error("root owns no durable scope: cannot name the knowledge tree");
  return scope.knowledge(...segments);
}
function readIfFile2(abs) {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs12.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function writeFile(ctx, abs, text) {
  if (ctx.dryRun) return;
  fs12.mkdirSync(path17.dirname(abs), { recursive: true });
  fs12.writeFileSync(abs, text, "utf8");
}
function sha256(text) {
  return crypto3.createHash("sha256").update(text).digest("hex");
}
function filesUnder(dir, out = []) {
  for (const name of readdirSafe(dir)) {
    const abs = path17.join(dir, name);
    const st = lstatSafe(abs);
    if (!st) continue;
    if (st.isDirectory()) filesUnder(abs, out);
    else if (st.isFile()) out.push(abs);
  }
  return out;
}
function setByPath(target, dotted, value) {
  const parts = dotted.split(".");
  let node = target;
  for (const seg of parts.slice(0, -1)) {
    const next = node[seg];
    if (typeof next !== "object" || next === null || Array.isArray(next)) node[seg] = {};
    node = node[seg];
  }
  node[parts[parts.length - 1]] = value;
}
function getByPath(source, dotted) {
  let node = source;
  for (const seg of dotted.split(".")) {
    if (typeof node !== "object" || node === null) return void 0;
    node = node[seg];
  }
  return node;
}
function flatten(value, prefix = "", out = {}) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    if (prefix) out[prefix] = value;
    return out;
  }
  for (const [k, v] of Object.entries(value)) {
    flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}
function isPlainScalar(v) {
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}
function isIdentityEntry(key, raw, parsed, cfg) {
  const isDate = parsed instanceof Date || raw !== void 0 && TIMESTAMP_RE.test(raw);
  const text = raw !== void 0 ? raw : isPlainScalar(parsed) ? String(parsed) : void 0;
  const scalar = raw !== void 0 ? raw !== "" : isPlainScalar(parsed) && String(parsed) !== "";
  if (!scalar) return false;
  if (text !== void 0 && text.includes("\n")) return false;
  if (PINNED_KEYS.test(key)) return true;
  if (isDate || text === void 0) return cfg.findHostIdentity(key, "") !== null;
  return cfg.findHostIdentity(key, text) !== null;
}
function expectedAfterStrip(node, cfg) {
  if (Array.isArray(node)) {
    const out2 = [];
    for (const item of node) {
      const wasNonEmptyMapping = isPlainObject2(item) && Object.keys(item).length > 0;
      const next = expectedAfterStrip(item, cfg);
      if (wasNonEmptyMapping && isPlainObject2(next) && Object.keys(next).length === 0) continue;
      out2.push(next);
    }
    return out2;
  }
  if (!isPlainObject2(node)) return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (isIdentityEntry(key, void 0, value, cfg)) continue;
    out[key] = expectedAfterStrip(value, cfg);
  }
  return out;
}
function isPlainObject2(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
}
function sameData(a, b) {
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameData(item, b[i]));
  }
  if (isPlainObject2(a) || isPlainObject2(b)) {
    if (!isPlainObject2(a) || !isPlainObject2(b)) return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(
      (k) => kb.includes(k) && sameData(a[k], b[k])
    );
  }
  return a === b;
}
function splitInlineValue(rawValue) {
  if (rawValue.trimStart().startsWith("#")) return { value: "", comment: rawValue.trim() };
  const quote = /^["']/.exec(rawValue.trimStart());
  if (quote) {
    const text = rawValue.trimStart();
    const q = text[0];
    let i = 1;
    while (i < text.length) {
      if (q === '"' && text[i] === "\\") i += 2;
      else if (q === "'" && text[i] === "'" && text[i + 1] === "'") i += 2;
      else if (text[i] === q) break;
      else i += 1;
    }
    const rest = text.slice(i + 1).trim();
    return { value: text.slice(1, i), comment: rest.startsWith("#") ? rest : null };
  }
  const hash = rawValue.search(/[ \t]#/);
  if (hash >= 0) return { value: rawValue.slice(0, hash).trim(), comment: rawValue.slice(hash + 1).trim() };
  return { value: rawValue.trim(), comment: null };
}
function scanLines(lines) {
  const scan = [];
  const protectedLines = /* @__PURE__ */ new Set();
  let pending = null;
  let contentIndent = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const blank = line.trim() === "";
    const indent = line.length - line.trimStart().length;
    if (pending !== null || contentIndent !== null) {
      if (blank) {
        protectedLines.add(i);
        continue;
      }
      if (contentIndent === null) {
        const base = pending.base;
        const resolved = pending.explicit !== null ? base + pending.explicit : indent;
        if (resolved <= base) {
          pending = null;
        } else {
          contentIndent = resolved;
          pending = null;
          if (indent >= contentIndent) {
            protectedLines.add(i);
            continue;
          }
          contentIndent = null;
        }
      } else if (indent >= contentIndent) {
        protectedLines.add(i);
        continue;
      } else {
        contentIndent = null;
      }
    }
    if (blank || /^\s*#/.test(line)) continue;
    const m = MAP_ENTRY.exec(line);
    if (!m) continue;
    const [, pad, dash, dashGap, key, , rawValue] = m;
    const keyCol = pad.length + (dash ? 1 + (dashGap ?? "").length : 0);
    const header = BLOCK_SCALAR.exec(line);
    if (header) {
      pending = { base: keyCol, explicit: header[1] === "" ? null : Number(header[1]) };
      contentIndent = null;
    }
    const split = rawValue === void 0 ? null : splitInlineValue(rawValue);
    scan.push({
      idx: i,
      indent: pad.length,
      dash: dash === "-",
      keyCol,
      key: key.replace(/^["'](.*)["']$/, "$1"),
      value: split === null ? void 0 : split.value,
      comment: split === null ? null : split.comment,
      rawValue: rawValue ?? ""
    });
  }
  return { scan, protectedLines };
}
function commentsIn(text) {
  const lines = text.split("\n");
  const { protectedLines } = scanLines(lines);
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (protectedLines.has(i)) continue;
    const line = lines[i];
    if (/^\s*#/.test(line)) {
      out.push(line.trim());
      continue;
    }
    const m = MAP_ENTRY.exec(line);
    if (!m) continue;
    const rawValue = m[6];
    if (rawValue === void 0) continue;
    const { comment } = splitInlineValue(rawValue);
    if (comment !== null) out.push(comment);
  }
  return out.sort();
}
function stripHostIdentityFromYaml(text, cfg, commentsOf = commentsIn) {
  const yaml2 = loadYamlApi();
  let doc;
  try {
    doc = yaml2.load(text);
  } catch (e) {
    return { next: text, removed: [], parseError: e.message };
  }
  if (doc === null || doc === void 0 || typeof doc !== "object") {
    return { next: text, removed: [] };
  }
  const lines = text.split("\n");
  const { scan, protectedLines } = scanLines(lines);
  const removed = [];
  const deleted = /* @__PURE__ */ new Set();
  const rewritten = /* @__PURE__ */ new Map();
  const promotedItems = /* @__PURE__ */ new Set();
  const keptComments = /* @__PURE__ */ new Map();
  const block = (reason, line) => ({
    next: text,
    removed: [],
    blockReason: reason,
    blockLine: line === void 0 ? void 0 : line + 1
  });
  for (let n = 0; n < scan.length; n += 1) {
    const node = scan[n];
    if (node.key === null || node.value === void 0) continue;
    const flow = /^[[{]/.test(node.rawValue.trim());
    if (flow) {
      const pairs = node.rawValue.matchAll(/([A-Za-z_][\w.-]*)\s*:\s*([^,{}[\]]+)/g);
      for (const [, k, v] of pairs) {
        if (isIdentityEntry(k, v.trim(), void 0, cfg)) {
          return block(`flow-style mapping carries host/model identity (${k}: ${v.trim()})`, node.idx);
        }
      }
      continue;
    }
    if (!isIdentityEntry(node.key, node.value, void 0, cfg)) continue;
    if (/^\t| \t/.test(lines[node.idx]) || lines.some((l, i) => !protectedLines.has(i) && /^\t/.test(l))) {
      return block("tab-indented YAML cannot be edited by line", node.idx);
    }
    if (lines.some((l, i) => i > 0 && !protectedLines.has(i) && /^(---|\.\.\.)\s*$/.test(l))) {
      return block("multi-document YAML", node.idx);
    }
    const anchorAt = lines.findIndex((l, i) => !protectedLines.has(i) && /(^|\s)(<<:|[&*][A-Za-z_])/.test(l));
    if (anchorAt >= 0) return block("anchor or alias in the document", anchorAt);
    removed.push(`${node.key}: ${node.value}`);
    if (node.comment !== null) keptComments.set(node.idx, { indent: node.indent, text: node.comment });
    if (!node.dash) {
      deleted.add(node.idx);
      continue;
    }
    const body = [];
    for (let k = n + 1; k < scan.length; k += 1) {
      if (scan[k].indent <= node.indent) break;
      if (scan[k].indent === node.keyCol) body.push(scan[k].idx);
    }
    if (body.length === 0) {
      deleted.add(node.idx);
      continue;
    }
    const promote = body[0];
    promotedItems.add(node.idx);
    const promoted = lines[promote];
    if (promoted.length - promoted.trimStart().length !== node.keyCol) {
      return block("sequence item continuation is not at the key column", promote);
    }
    const dashGap = " ".repeat(node.keyCol - node.indent - 1);
    deleted.add(node.idx);
    rewritten.set(promote, `${" ".repeat(node.indent)}-${dashGap}${promoted.trimStart()}`);
  }
  if (removed.length === 0) return { next: text, removed: [] };
  for (let n = 0; n < scan.length; n += 1) {
    const parent = scan[n];
    if (parent.key === null || parent.value !== void 0 && parent.value !== "") continue;
    if (deleted.has(parent.idx) || rewritten.has(parent.idx)) continue;
    const direct = [];
    let childIndent = null;
    for (let k = n + 1; k < scan.length; k += 1) {
      const c = scan[k];
      if (c.indent < parent.indent) break;
      if (c.indent === parent.indent && !c.dash) break;
      if (childIndent === null) childIndent = c.indent;
      if (c.indent < childIndent) break;
      if (c.indent === childIndent) direct.push(c);
    }
    if (direct.length === 0) continue;
    if (!direct.every((c) => deleted.has(c.idx) && !promotedItems.has(c.idx))) continue;
    const empty = direct[0].dash ? "[]" : "{}";
    const moved = [];
    for (const child of direct) {
      const kept = keptComments.get(child.idx);
      if (kept === void 0) continue;
      moved.push(`${" ".repeat(parent.indent)}${kept.text}`);
      keptComments.delete(child.idx);
    }
    const parentLine = lines[parent.idx];
    const parentComment = parent.comment;
    const upToComment = parentComment === null ? "" : parentLine.slice(0, parentLine.lastIndexOf(parentComment));
    const head = parentComment === null ? parentLine.replace(/:\s*$/, "") : upToComment.replace(/[:\s]*$/, "");
    const tail = parentComment === null ? "" : `${/(\s*)$/.exec(upToComment)?.[1] ?? " "}${parentComment}`;
    rewritten.set(parent.idx, [...moved, `${head}: ${empty}${tail}`].join("\n"));
  }
  const next = lines.map((line, i) => {
    if (!deleted.has(i)) return rewritten.get(i) ?? line;
    const kept = keptComments.get(i);
    return kept === void 0 ? null : `${" ".repeat(kept.indent)}${kept.text}`;
  }).filter((line) => line !== null).join("\n");
  let after;
  try {
    after = yaml2.load(next);
  } catch (e) {
    return block(`the line edit produced unparseable YAML (${e.message})`);
  }
  if (!sameData(after, expectedAfterStrip(doc, cfg))) {
    return block("the line edit would change data other than the host/model identity");
  }
  const before = commentsOf(text);
  const afterComments = commentsOf(next);
  const pool = [...afterComments];
  const lost = [];
  for (const comment of before) {
    const at = pool.indexOf(comment);
    if (at < 0) lost.push(comment);
    else pool.splice(at, 1);
  }
  if (lost.length > 0) return { next: text, removed: [], lostComments: lost };
  return { next, removed };
}
function terminalRunStatus(runYaml) {
  let doc;
  try {
    doc = loadYamlApi().load(runYaml);
  } catch {
    return null;
  }
  if (doc === null || typeof doc !== "object" || Array.isArray(doc)) return null;
  const value = doc["status"];
  if (typeof value !== "string") return null;
  const status = value.trim().toLowerCase();
  return TERMINAL_STATUSES.includes(status) ? status : null;
}
function withRetiredTrees(steps) {
  const at = steps.findIndex((st) => st.id === "v3-run-index");
  return [...steps.slice(0, at), v3RetiredTrees, ...steps.slice(at)];
}
var crypto3, fs12, path17, KNOWLEDGE_PREFIX, DERIVED_PATTERNS, v1Content, settingsPolicySplit, PINNED_KEYS, TIMESTAMP_RE, BLOCK_SCALAR, MAP_ENTRY, ktd22Strip, CACHE_TARGETS, cachesOut, TERMINAL_STATUSES, closedRunReceipts, currentRunIdRetire, LEGACY_VERSION_TREE, skillVersionsDelete, AUTHORED_REGISTRIES, DERIVED_REGISTRIES, registryYamlRetire, RETIRED_TREES_STEP, RETIRED_TREES, v3RetiredTrees, glossaryCreate, UPGRADE_STEPS, UPGRADE_STEP_IDS;
var init_upgrade_steps = __esm({
  "src/domains/state/upgrade-steps.ts"() {
    crypto3 = __toESM(require("node:crypto"));
    fs12 = __toESM(require("node:fs"));
    path17 = __toESM(require("node:path"));
    init_upgrade_glossary();
    init_upgrade_steps_v3();
    init_storage_fs();
    init_storage_policy();
    init_kernel();
    KNOWLEDGE_PREFIX = `.guild/${DURABLE_SUBTREES.knowledge}`;
    DERIVED_PATTERNS = Object.freeze([
      /^indexes(\/|$)/,
      /^index\.sqlite$/,
      /^hosts(\/|$)/,
      /^current-run-id$/,
      /^agents\/registry\.yaml$/,
      /^skills\/registry\.yaml$/,
      /^bus\/\.lock$/,
      /(^|\/)\.tmp-[^/]+$/
    ]);
    v1Content = {
      id: "v1-content",
      cls: "durable",
      layout: 2,
      source: "proposal \xA721.7",
      affects: [".guild"],
      apply(ctx) {
        if (!ctx.v1) {
          return {
            status: "skipped",
            detail: "no v1 converter provided by this entry point; legacy content left untouched",
            paths: []
          };
        }
        const r = ctx.v1({ root: ctx.root, dryRun: ctx.dryRun });
        const complaints = [r.error, ...r.warnings ?? []].filter((m) => typeof m === "string" && m !== "");
        if (complaints.length > 0 || r.action === "error" || r.action === "corrupt-blocked") {
          return {
            status: "failed",
            detail: `v1 converter reported ${complaints.length || 1} problem(s): ${complaints.join("; ") || r.action}`,
            paths: []
          };
        }
        if (r.classification === "v2" || r.classification === "none" || r.action === "v2-noop" || r.action === "none") {
          return { status: "skipped", detail: `v1 converter: ${r.classification}/${r.action} \u2014 nothing to convert`, paths: [] };
        }
        return {
          status: "completed",
          detail: `v1 converter: ${r.classification}/${r.action}, ${r.changed} artifact(s)`,
          paths: [".guild"]
        };
      }
    };
    settingsPolicySplit = {
      id: "settings-policy-split",
      cls: "durable",
      layout: 2,
      source: "proposal \xA721.6",
      affects: [".guild/settings.json", ".guild/config"],
      apply(ctx) {
        const legacy = readIfFile2(path17.join(ctx.guildDir, "settings.json"));
        if (legacy === null) return { status: "skipped", detail: "no .guild/settings.json to split", paths: [] };
        let parsed;
        try {
          parsed = JSON.parse(legacy);
        } catch {
          return { status: "skipped", detail: ".guild/settings.json is not parseable JSON \u2014 preserved, not split", paths: [] };
        }
        if (!ctx.policy) {
          return { status: "failed", detail: "no policy classifier injected; settings.json left unsplit", paths: [] };
        }
        const cfg = ctx.policy;
        const flat = flatten(parsed);
        const policy = {};
        let dropped = 0;
        for (const [key, value] of Object.entries(flat)) {
          const canonical = cfg.canonicalPolicyKey(key);
          if (!cfg.isPolicyKey(canonical)) {
            dropped += 1;
            continue;
          }
          if (cfg.findHostIdentity(canonical, value) !== null) {
            dropped += 1;
            continue;
          }
          setByPath(policy, canonical, value);
        }
        const targets = [];
        if (ctx.storage.project) targets.push(ctx.storage.project.config());
        if (ctx.storage.workspace) targets.push(ctx.storage.workspace.config());
        if (targets.length === 0) return { status: "skipped", detail: "root owns no durable config scope", paths: [] };
        const written = [];
        for (const target of targets) {
          const existing = readIfFile2(target);
          let base = {};
          if (existing !== null) {
            try {
              const value = JSON.parse(existing);
              if (value === null || typeof value !== "object" || Array.isArray(value)) {
                throw new Error("top level is not a JSON object");
              }
              base = value;
            } catch (e) {
              const where = rel2(ctx, target);
              return {
                status: "blocked_confirm",
                detail: `${where} is not parseable JSON (${e.message}) \u2014 left byte-identical, not replaced`,
                paths: [where],
                question: `settings-policy-split cannot read ${where}: ${e.message}. Fix or remove that file, then re-run the upgrade. Replace it with a fresh policy file?`
              };
            }
          }
          let added = 0;
          for (const [key, value] of Object.entries(flatten(policy))) {
            if (getByPath(base, key) !== void 0) continue;
            setByPath(base, key, value);
            added += 1;
          }
          if (added === 0) continue;
          writeFile(ctx, target, `${JSON.stringify(base, null, 2)}
`);
          written.push(rel2(ctx, target));
        }
        if (written.length === 0) {
          return { status: "skipped", detail: "policy keys already present in every scoped config file", paths: [] };
        }
        return {
          status: "completed",
          detail: `split ${Object.keys(flatten(policy)).length} policy key(s) into ${written.join(" + ")}` + (dropped > 0 ? `; ${dropped} non-policy/inventory key(s) not transferred (KTD22)` : "") + (written.length === 2 ? "; hybrid root \u2014 the legacy dual-role file was split into both scopes" : ""),
          paths: written
        };
      }
    };
    PINNED_KEYS = /^(host|host_id|host_family|model|model_id|model_name|models)$/;
    TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}([Tt ].*)?$/;
    BLOCK_SCALAR = /:\s*[|>]([0-9]?)[+-]?\s*(#.*)?$/;
    MAP_ENTRY = /^(\s*)(?:(-)(\s+))?("[^"]*"|'[^']*'|[^\s#][^:]*?):(?:(\s+)(.*))?$/;
    ktd22Strip = {
      id: "ktd22-host-identity-strip",
      cls: "durable",
      layout: 2,
      source: "KTD22 / R38",
      affects: [".guild/initiatives", ".guild/team", ".guild/teams"],
      apply(ctx) {
        if (!ctx.policy) {
          return { status: "failed", detail: "no policy classifier injected; host/model pins left in place", paths: [] };
        }
        const cfg = ctx.policy;
        const roots = ["initiatives", "team", "teams"].map((d) => path17.join(ctx.guildDir, d));
        const touched = [];
        let removedTotal = 0;
        for (const dir of roots) {
          if (!isContainedRealDir(dir, ctx.guildDir)) continue;
          for (const abs of filesUnder(dir)) {
            if (!/\.ya?ml$/.test(abs)) continue;
            const text = readIfFile2(abs);
            if (text === null) continue;
            const { next, removed, parseError, blockReason, blockLine, lostComments } = stripHostIdentityFromYaml(text, cfg);
            if (parseError !== void 0) {
              const where = rel2(ctx, abs);
              return {
                status: "blocked_confirm",
                detail: `${where} is not parseable YAML (${parseError}) \u2014 left byte-identical, not rewritten`,
                paths: [where],
                question: `ktd22-host-identity-strip cannot parse ${where}: ${parseError}. Fix that file, then re-run the upgrade. Skip it and continue?`
              };
            }
            if (lostComments !== void 0 && lostComments.length > 0) {
              return {
                status: "failed",
                detail: `${rel2(ctx, abs)}: the strip would drop ${lostComments.length} comment(s) (${lostComments.join(" / ")}) \u2014 nothing was written`,
                paths: [rel2(ctx, abs)]
              };
            }
            if (blockReason !== void 0) {
              const where = blockLine === void 0 ? rel2(ctx, abs) : `${rel2(ctx, abs)}:${blockLine}`;
              return {
                status: "blocked_confirm",
                detail: `${where} carries host/model identity this step cannot remove by line (${blockReason}) \u2014 left byte-identical`,
                paths: [rel2(ctx, abs)],
                question: `ktd22-host-identity-strip cannot safely edit ${where}: ${blockReason}. Remove the host/model identity there by hand, then re-run the upgrade. Skip it and continue?`
              };
            }
            if (removed.length === 0) continue;
            writeFile(ctx, abs, next);
            touched.push(rel2(ctx, abs));
            removedTotal += removed.length;
          }
        }
        if (touched.length === 0) {
          return { status: "skipped", detail: "no host or model identity pinned in durable initiative/team files", paths: [] };
        }
        return {
          status: "completed",
          detail: `stripped ${removedTotal} host/model pin(s) from ${touched.length} durable file(s)`,
          paths: touched
        };
      }
    };
    CACHE_TARGETS = Object.freeze(["indexes", "index.sqlite", "hosts"]);
    cachesOut = {
      id: "caches-out",
      cls: "safe-local",
      layout: 2,
      source: "proposal \xA721.11",
      affects: [],
      apply(ctx) {
        const removed = [];
        for (const name of CACHE_TARGETS) {
          const abs = path17.join(ctx.guildDir, name);
          const st = lstatSafe(abs);
          if (!st) continue;
          if (classifyPath(name) !== "derived") {
            return {
              status: "blocked_confirm",
              detail: `refusing to remove non-derived path .guild/${name}`,
              paths: [rel2(ctx, abs)],
              question: `caches-out wants to delete .guild/${name}, which is not classified derived. Delete it?`
            };
          }
          if (ctx.dryRun) {
            removed.push(rel2(ctx, abs));
            continue;
          }
          if (st.isDirectory()) {
            if (removeContainedTree(abs, ctx.guildDir) !== null) removed.push(rel2(ctx, abs));
          } else {
            fs12.rmSync(abs, { force: true });
            removed.push(rel2(ctx, abs));
          }
        }
        if (removed.length === 0) return { status: "skipped", detail: "no derived cache left under .guild", paths: [] };
        return {
          status: "completed",
          detail: `removed ${removed.length} derived cache path(s); V2 rebuilds them on the platform cache root`,
          paths: removed
        };
      }
    };
    TERMINAL_STATUSES = Object.freeze([
      "closed",
      "complete",
      "completed",
      "done",
      "failed",
      "aborted",
      "cancelled",
      "canceled"
    ]);
    closedRunReceipts = {
      id: "closed-run-receipts",
      cls: "durable",
      layout: 2,
      source: "proposal \xA721.10",
      affects: [".guild/runs"],
      apply(ctx) {
        const runsDir = path17.join(ctx.guildDir, "runs");
        if (!isContainedRealDir(runsDir, ctx.guildDir)) {
          return { status: "skipped", detail: "no .guild/runs tree", paths: [] };
        }
        const written = [];
        let open = 0;
        for (const name of readdirSafe(runsDir)) {
          if (name.startsWith("_")) continue;
          const runDir = path17.join(runsDir, name);
          if (!isContainedRealDir(runDir, ctx.guildDir)) continue;
          const receipt = path17.join(runDir, "receipt.json");
          if (lstatSafe(receipt)) continue;
          const runYaml = readIfFile2(path17.join(runDir, "run.yaml"));
          if (runYaml === null) continue;
          const status = terminalRunStatus(runYaml);
          if (status === null) {
            open += 1;
            continue;
          }
          writeFile(
            ctx,
            receipt,
            `${JSON.stringify(
              {
                schema_version: "guild.run_receipt.v1",
                run_id: name,
                status,
                source: "layout-upgrade",
                generated_at: ctx.now()
              },
              null,
              2
            )}
`
          );
          written.push(rel2(ctx, receipt));
        }
        if (written.length === 0) {
          return {
            status: "skipped",
            detail: `every legacy run already has a receipt or is not terminal (${open} left open)`,
            paths: []
          };
        }
        return {
          status: "completed",
          detail: `wrote ${written.length} run receipt(s); ${open} non-terminal run(s) left untouched (never falsely closed)`,
          paths: written
        };
      }
    };
    currentRunIdRetire = {
      id: "current-run-id-retire",
      cls: "safe-local",
      layout: 2,
      source: "proposal \xA721.10",
      affects: [],
      apply(ctx) {
        const abs = path17.join(ctx.guildDir, "current-run-id");
        const text = readIfFile2(abs);
        if (text === null) return { status: "skipped", detail: "no current-run-id sentinel", paths: [] };
        const captured = text.trim();
        if (classifyPath("current-run-id") !== "derived") {
          return {
            status: "blocked_confirm",
            detail: "current-run-id is not classified derived",
            paths: [rel2(ctx, abs)],
            question: "current-run-id-retire wants to delete .guild/current-run-id. Delete it?"
          };
        }
        if (!ctx.dryRun) fs12.rmSync(abs, { force: true });
        return {
          status: "completed",
          detail: `captured run binding "${captured}" and retired the singleton sentinel; V2 writers never recreate it`,
          paths: [rel2(ctx, abs)]
        };
      }
    };
    LEGACY_VERSION_TREE = "skill-versions";
    skillVersionsDelete = {
      id: "skill-versions-delete",
      cls: "safe-local",
      layout: 2,
      source: "proposal \xA721.12 / R60",
      affects: [],
      apply(ctx) {
        const dir = path17.join(ctx.guildDir, LEGACY_VERSION_TREE);
        if (!isContainedRealDir(dir, ctx.guildDir)) {
          return { status: "skipped", detail: `no leftover ${LEGACY_VERSION_TREE} tree`, paths: [] };
        }
        const snapshots = filesUnder(dir);
        if (snapshots.length === 0) {
          if (!ctx.dryRun) removeContainedTree(dir, ctx.guildDir);
          return { status: "completed", detail: `removed the empty ${LEGACY_VERSION_TREE} tree`, paths: [rel2(ctx, dir)] };
        }
        const live = /* @__PURE__ */ new Set();
        const skillsDir = path17.join(ctx.guildDir, "skills");
        if (isContainedRealDir(skillsDir, ctx.guildDir)) {
          for (const abs of filesUnder(skillsDir)) {
            const text = readIfFile2(abs);
            if (text !== null) live.add(sha256(text));
          }
        }
        const unique = snapshots.filter((abs) => {
          const text = readIfFile2(abs);
          return text === null || !live.has(sha256(text));
        });
        if (unique.length > 0) {
          return {
            status: "blocked_confirm",
            detail: `${unique.length} legacy snapshot(s) carry content no live skill body has`,
            paths: unique.slice(0, 10).map((abs) => rel2(ctx, abs)),
            question: `skill-versions-delete found ${unique.length} snapshot(s) under .guild/${LEGACY_VERSION_TREE}/ whose content is NOT in any live .guild/skills/** body, so they are not derived. Review them and either keep the tree or remove it yourself, then re-run \`config migrate --mode=migrate\`.`
          };
        }
        if (!ctx.dryRun) removeContainedTree(dir, ctx.guildDir);
        return {
          status: "completed",
          detail: `removed ${snapshots.length} redundant snapshot(s); every one matched a live skill body`,
          paths: [rel2(ctx, dir)]
        };
      }
    };
    AUTHORED_REGISTRIES = Object.freeze(["loops/registry.yaml", "workflows/registry.yaml"]);
    DERIVED_REGISTRIES = Object.freeze(["agents/registry.yaml", "skills/registry.yaml"]);
    registryYamlRetire = {
      id: "registry-yaml-retire",
      cls: "durable",
      layout: 2,
      source: "KTD56 / R68",
      affects: [".guild/loops", ".guild/workflows", ".guild/agents/registry.yaml", ".guild/skills/registry.yaml"],
      apply(ctx) {
        const changed = [];
        for (const relPath of DERIVED_REGISTRIES) {
          const abs = path17.join(ctx.guildDir, relPath);
          if (!lstatSafe(abs)) continue;
          if (classifyPath(relPath) !== "derived") continue;
          if (!ctx.dryRun) fs12.rmSync(abs, { force: true });
          changed.push(rel2(ctx, abs));
        }
        for (const relPath of AUTHORED_REGISTRIES) {
          const abs = path17.join(ctx.guildDir, relPath);
          const text = readIfFile2(abs);
          if (text === null) continue;
          const target = path17.join(ctx.guildDir, "artifacts", "legacy", relPath.replace("/", "-"));
          if (lstatSafe(target)) {
            if (readIfFile2(target) !== text) {
              return {
                status: "blocked_confirm",
                detail: `.guild/${relPath} differs from its preserved copy ${rel2(ctx, target)}`,
                paths: [rel2(ctx, abs), rel2(ctx, target)],
                question: `registry-yaml-retire found .guild/${relPath} and a different preserved copy at ${rel2(ctx, target)}. Keep which one?`
              };
            }
            if (!ctx.dryRun) fs12.rmSync(abs, { force: true });
            changed.push(`${rel2(ctx, abs)} (already preserved at ${rel2(ctx, target)})`);
            continue;
          }
          writeFile(ctx, target, text);
          if (!ctx.dryRun) fs12.rmSync(abs, { force: true });
          changed.push(`${rel2(ctx, abs)} \u2192 ${rel2(ctx, target)}`);
        }
        if (changed.length === 0) {
          return { status: "skipped", detail: "no registry YAML left to retire", paths: [] };
        }
        return {
          status: "completed",
          detail: `retired ${changed.length} registry file(s); authored ones were preserved under artifacts/legacy/, not deleted`,
          paths: changed
        };
      }
    };
    RETIRED_TREES_STEP = "v3-retired-trees";
    RETIRED_TREES = Object.freeze(["loops", "workflows", LEGACY_VERSION_TREE]);
    v3RetiredTrees = {
      id: RETIRED_TREES_STEP,
      cls: "durable",
      layout: 3,
      source: "KTD48 / KTD56 (layout 3 table)",
      affects: RETIRED_TREES.map((t) => `.guild/${t}`),
      apply(ctx) {
        const trees = RETIRED_TREES.map((t) => ({ name: t, abs: path17.join(ctx.guildDir, t) })).filter((t) => lstatSafe(t.abs));
        if (trees.length === 0) return { status: "skipped", detail: "no retired tree left", paths: [] };
        const live = /* @__PURE__ */ new Set();
        const skillsDir = path17.join(ctx.guildDir, "skills");
        if (isContainedRealDir(skillsDir, ctx.guildDir)) {
          for (const abs of filesUnder(skillsDir)) {
            const text = readIfFile2(abs);
            if (text !== null) live.add(sha256(text));
          }
        }
        const keep = [];
        let dropped = 0;
        for (const t of trees) {
          if (!isContainedRealDir(t.abs, ctx.guildDir)) {
            return {
              status: "blocked_confirm",
              detail: `.guild/${t.name} is not a plain directory`,
              paths: [rel2(ctx, t.abs)],
              question: `${RETIRED_TREES_STEP} found .guild/${t.name} as a link or file. Remove or move it yourself, then re-run \`config migrate --mode=migrate\`.`
            };
          }
          for (const abs of filesUnder(t.abs)) {
            const text = readIfFile2(abs);
            if (text === null) continue;
            if (t.name === LEGACY_VERSION_TREE && live.has(sha256(text))) {
              dropped += 1;
              continue;
            }
            const relPath = path17.relative(t.abs, abs).split(path17.sep).join("-");
            const to = path17.join(ctx.guildDir, "artifacts", "legacy", `${t.name}-${relPath}`);
            const existing = readIfFile2(to);
            if (existing !== null && existing !== text) {
              return {
                status: "blocked_confirm",
                detail: `${rel2(ctx, abs)} differs from its preserved copy ${rel2(ctx, to)}`,
                paths: [rel2(ctx, abs), rel2(ctx, to)],
                question: `${RETIRED_TREES_STEP} found ${rel2(ctx, abs)} and a different preserved copy at ${rel2(ctx, to)}. Keep which one?`
              };
            }
            if (existing === null) keep.push({ from: abs, to, text });
          }
        }
        for (const k of keep) writeFile(ctx, k.to, k.text);
        if (!ctx.dryRun) for (const t of trees) removeContainedTree(t.abs, ctx.guildDir);
        const names = trees.map((t) => `.guild/${t.name}/`).join(", ");
        return {
          status: "completed",
          detail: `${ctx.dryRun ? "would remove" : "removed"} ${names}; ${keep.length} file(s) preserved under artifacts/legacy/, ${dropped} snapshot(s) matching a live skill body dropped`,
          paths: [...trees.map((t) => rel2(ctx, t.abs)), ...keep.map((k) => rel2(ctx, k.to))]
        };
      }
    };
    glossaryCreate = {
      id: "glossary-create",
      cls: "durable",
      layout: 2,
      source: "R80 / KTD70",
      // The KNOWLEDGE TREE, not just the file: a durable step must not write into a
      // tree whose tracked pages are dirty, even when its own target does not exist yet.
      affects: [KNOWLEDGE_PREFIX],
      apply(ctx) {
        const abs = knowledgeDir(ctx, "glossary.md");
        if (lstatSafe(abs)) {
          return {
            status: "skipped",
            detail: "project glossary already exists \u2014 feedstock never replaces it (R80)",
            paths: []
          };
        }
        writeFile(ctx, abs, GLOSSARY_FEEDSTOCK);
        return { status: "completed", detail: "created the root glossary page from plugin feedstock", paths: [rel2(ctx, abs)] };
      }
    };
    UPGRADE_STEPS = deepFreeze([
      v1Content,
      settingsPolicySplit,
      ktd22Strip,
      cachesOut,
      closedRunReceipts,
      currentRunIdRetire,
      skillVersionsDelete,
      registryYamlRetire,
      glossaryCreate,
      ...withRetiredTrees(V3_STEPS)
    ]);
    UPGRADE_STEP_IDS = Object.freeze(UPGRADE_STEPS.map((s) => s.id));
  }
});

// src/domains/state/upgrade-runner.ts
var init_upgrade_runner = __esm({
  "src/domains/state/upgrade-runner.ts"() {
    init_storage_layout();
    init_storage_roots();
    init_storage_fs();
    init_storage_policy();
    init_upgrade_journal();
    init_upgrade_steps();
  }
});

// src/domains/state/wiki-importance.ts
var STRUCTURAL_BASENAMES;
var init_wiki_importance = __esm({
  "src/domains/state/wiki-importance.ts"() {
    init_kernel();
    init_frontmatter();
    STRUCTURAL_BASENAMES = sealSet([
      "index.md",
      "readme.md",
      "log.md",
      "query.md",
      "transfer-manifest.md"
    ], "STRUCTURAL_BASENAMES");
  }
});

// src/domains/state/detect.ts
var init_detect = __esm({
  "src/domains/state/detect.ts"() {
    init_storage_roots();
    init_storage_indexes();
  }
});

// src/domains/state/federated-query.ts
function federatedQuery(root, query, scope) {
  const manifestPath = path18.join(durableGuildDir(root), "workspace.json");
  if (!fs13.existsSync(manifestPath)) {
    throw new Error(`workspace.json not found at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs13.readFileSync(manifestPath, "utf8"));
  let candidates = manifest.sub_guilds.filter((sg) => sg.has_wiki);
  if (scope !== void 0) {
    const named = candidates.find((sg) => sg.name === scope);
    if (!named) {
      process.stderr.write(
        `[workspace/federated-query] WARN: scope "${scope}" not found or has no wiki \u2014 0 query steps
`
      );
      candidates = [];
    } else {
      candidates = [named];
    }
  }
  if (candidates.length === 0 && scope === void 0) {
    process.stderr.write(
      `[workspace/federated-query] WARN: no sub_guilds with has_wiki=true \u2014 0 query steps
`
    );
  }
  const steps = [];
  for (const sg of candidates) {
    const subAbsPath = path18.resolve(root, sg.path);
    steps.push({
      type: "query",
      sub_guild: sg.name,
      tool: "wiki_search",
      cwd: subAbsPath,
      query
    });
  }
  steps.push({
    type: "merge_and_tag",
    description: "Merge results from all query steps; tag each result hit with its source sub_guild name. Deduplicate by page path if the same page appears via multiple guild-memory calls. Present to the user with [sub_guild: <name>] provenance."
  });
  return { query, steps };
}
function parseArgs(argv) {
  let cwd;
  let query;
  let scope;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cwd" && argv[i + 1]) cwd = argv[++i];
    else if (arg === "--query" && argv[i + 1]) query = argv[++i];
    else if (arg === "--scope" && argv[i + 1]) scope = argv[++i];
  }
  return { cwd, query, scope };
}
function runFederatedQueryCli(argv = process.argv.slice(2)) {
  const { cwd: cwdArg, query, scope } = parseArgs(argv);
  const cwd = cwdArg ?? process.env["GUILD_CWD"] ?? process.cwd();
  if (!query) {
    process.stderr.write(`[workspace/federated-query] ERROR: --query is required
`);
    process.exit(1);
  }
  if (!fs13.existsSync(path18.join(durableGuildDir(cwd), "workspace.json"))) {
    process.stderr.write(
      `[workspace/federated-query] ERROR: no workspace.json at ${path18.join(durableGuildDir(cwd), "workspace.json")}
`
    );
    process.exit(1);
  }
  try {
    const plan = federatedQuery(cwd, query, scope);
    process.stdout.write(JSON.stringify(plan, null, 2) + "\n");
  } catch (e) {
    process.stderr.write(`[workspace/federated-query] ERROR: ${e.message}
`);
    process.exit(2);
  }
}
var fs13, path18;
var init_federated_query = __esm({
  "src/domains/state/federated-query.ts"() {
    fs13 = __toESM(require("fs"));
    path18 = __toESM(require("path"));
    init_storage_roots();
    if (typeof module !== "undefined" && require.main === module && /^federated-query\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
      runFederatedQueryCli();
    }
  }
});

// src/domains/state/promote-upstream.ts
function validateRunId(runId) {
  if (!runId || !runId.trim()) return false;
  if (runId.includes("\0")) return false;
  if (runId.startsWith("/") || runId.startsWith("\\")) return false;
  if (runId.includes("/") || runId.includes("\\")) return false;
  if (runId === ".") return false;
  if (runId === ".." || runId.startsWith("..")) return false;
  if (runId.includes("..")) return false;
  return true;
}
function isCrossCutting(candidate) {
  if (candidate.upstream === true) return true;
  if (Array.isArray(candidate.applies_to) && candidate.applies_to.length > 1) return true;
  return false;
}
function readSubGuilds(workspaceRoot2) {
  const manifestPath = path19.join(durableGuildDir(workspaceRoot2), "workspace.json");
  if (!fs14.existsSync(manifestPath)) return [];
  try {
    const raw = JSON.parse(fs14.readFileSync(manifestPath, "utf8"));
    const sgs = raw["sub_guilds"];
    if (!Array.isArray(sgs)) return [];
    return sgs.map((sg) => ({
      name: String(sg["name"] ?? ""),
      path: String(sg["path"] ?? sg["name"] ?? "")
    }));
  } catch {
    return [];
  }
}
function findHarvestFiles(childDir) {
  const runsDir = path19.join(durableGuildDir(childDir), "runs");
  if (!fs14.existsSync(runsDir)) return [];
  const results = [];
  try {
    const runIds = fs14.readdirSync(runsDir);
    for (const runId of runIds) {
      const candidate = path19.join(runsDir, runId, "learn", "harvest-candidates.json");
      if (fs14.existsSync(candidate)) {
        results.push(candidate);
      }
    }
  } catch {
  }
  return results;
}
function extractFromHarvestFile(harvestPath, childName, workspaceRoot2) {
  let raw;
  try {
    raw = JSON.parse(fs14.readFileSync(harvestPath, "utf8"));
  } catch {
    return [];
  }
  const sourcePath = path19.relative(workspaceRoot2, harvestPath);
  const staged = [];
  const wikiCandidates = Array.isArray(raw.wiki_candidates) ? raw.wiki_candidates : [];
  const decisionCandidates = Array.isArray(raw.decision_candidates) ? raw.decision_candidates : [];
  for (const wc of wikiCandidates) {
    if (!isCrossCutting(wc)) continue;
    const candidate = {
      kind: "wiki",
      id_or_title: wc.title ?? "(untitled)",
      source_repo: childName,
      source_path: sourcePath,
      source_refs: wc.source_refs ?? [],
      promotion_gate: wc.promotion_gate ?? "guild:wiki-ingest"
    };
    if (Array.isArray(wc.applies_to)) candidate.applies_to = wc.applies_to;
    if (wc.upstream === true) candidate.upstream = true;
    staged.push(candidate);
  }
  for (const dc of decisionCandidates) {
    if (!isCrossCutting(dc)) continue;
    const candidate = {
      kind: "decision",
      id_or_title: dc.decision ?? "(untitled decision)",
      source_repo: childName,
      source_path: sourcePath,
      source_refs: dc.source_refs ?? [],
      promotion_gate: dc.promotion_gate ?? "guild:decisions"
    };
    if (Array.isArray(dc.applies_to)) candidate.applies_to = dc.applies_to;
    if (dc.upstream === true) candidate.upstream = true;
    staged.push(candidate);
  }
  return staged;
}
function collectUpstreamCandidates(opts) {
  const { workspaceRoot: workspaceRoot2 } = opts;
  let children;
  if (opts.child) {
    const all2 = readSubGuilds(workspaceRoot2);
    const found = all2.find((sg) => sg.name === opts.child);
    children = found ? [found] : [{ name: opts.child, path: opts.child }];
  } else {
    children = readSubGuilds(workspaceRoot2);
  }
  const all = [];
  for (const child of children) {
    const childDir = path19.join(workspaceRoot2, child.path);
    const harvestFiles = findHarvestFiles(childDir);
    for (const hf of harvestFiles) {
      const from = extractFromHarvestFile(hf, child.name, workspaceRoot2);
      all.push(...from);
    }
  }
  return all;
}
function parseArgs2(argv) {
  let workspaceRoot2;
  let child;
  let runId;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--workspace-root" && argv[i + 1]) {
      workspaceRoot2 = argv[++i];
    } else if (arg === "--child" && argv[i + 1]) {
      child = argv[++i];
    } else if (arg === "--run-id" && argv[i + 1]) {
      runId = argv[++i];
    } else if (arg.startsWith("--workspace-root=")) {
      workspaceRoot2 = arg.slice("--workspace-root=".length);
    } else if (arg.startsWith("--child=")) {
      child = arg.slice("--child=".length);
    } else if (arg.startsWith("--run-id=")) {
      runId = arg.slice("--run-id=".length);
    }
  }
  return { workspaceRoot: workspaceRoot2, child, runId };
}
function runPromoteUpstreamCli(argv = process.argv.slice(2)) {
  const { workspaceRoot: rootArg, child, runId: runIdArg } = parseArgs2(argv);
  const workspaceRoot2 = rootArg ?? process.env["GUILD_CWD"] ?? process.cwd();
  if (!fs14.existsSync(workspaceRoot2) || !fs14.statSync(workspaceRoot2).isDirectory()) {
    process.stderr.write(
      `[promote-upstream] ERROR: --workspace-root "${workspaceRoot2}" is not a directory
`
    );
    process.exit(1);
  }
  const runId = runIdArg ?? `upstream-${child ?? "all"}`;
  if (!validateRunId(runId)) {
    process.stderr.write(
      `[promote-upstream] ERROR: invalid run-id "${runId}" \u2014 path traversal or separator detected
`
    );
    process.exit(1);
  }
  try {
    const candidates = collectUpstreamCandidates({ workspaceRoot: workspaceRoot2, child });
    const runsBase = path19.resolve(durableGuildDir(workspaceRoot2), "runs");
    const runsDir = path19.join(runsBase, runId);
    const manifestPath = path19.join(runsDir, "upstream-candidates.json");
    const resolvedRunsDir = path19.resolve(runsDir);
    if (!isWithin(resolvedRunsDir, runsBase) || resolvedRunsDir === runsBase) {
      process.stderr.write(
        `[promote-upstream] ERROR: resolved run dir "${resolvedRunsDir}" is not a strict subdirectory of the runs base
`
      );
      process.exit(1);
    }
    const prepared = prepareContainedWrite(workspaceRoot2, manifestPath, {
      policy: "physical"
    });
    if (isRefused(prepared)) {
      process.stderr.write(
        `[promote-upstream] ERROR: resolved run dir "${resolvedRunsDir}" escapes runs base [${prepared.code}] \u2014 ${prepared.detail}
`
      );
      process.exit(1);
    }
    const subGuilds = child ? [{ name: child, path: child }] : readSubGuilds(workspaceRoot2);
    const childrenScanned = subGuilds.map((sg) => sg.name);
    const manifest = {
      schema_version: "guild.upstream_candidates.v1",
      generated_at: (/* @__PURE__ */ new Date()).toISOString(),
      workspace_root: workspaceRoot2,
      children_scanned: childrenScanned,
      candidates
    };
    atomicWrite(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    const byRepo = /* @__PURE__ */ new Map();
    for (const c of candidates) {
      byRepo.set(c.source_repo, (byRepo.get(c.source_repo) ?? 0) + 1);
    }
    process.stdout.write(`[promote-upstream] Scanned: ${childrenScanned.join(", ") || "(none)"}
`);
    process.stdout.write(`[promote-upstream] Staged candidates: ${candidates.length}
`);
    for (const [repo, count] of byRepo) {
      process.stdout.write(`  ${repo}: ${count}
`);
    }
    process.stdout.write(
      `[promote-upstream] GATE REMINDER: Promotion to docs/knowledge/ happens ONLY via guild:wiki-ingest (human gate). This manifest is by-reference only.
`
    );
    process.stdout.write(`[promote-upstream] Manifest: ${manifestPath}
`);
  } catch (e) {
    process.stderr.write(`[promote-upstream] ERROR: ${e.message}
`);
    process.exit(2);
  }
}
var fs14, path19;
var init_promote_upstream = __esm({
  "src/domains/state/promote-upstream.ts"() {
    fs14 = __toESM(require("fs"));
    path19 = __toESM(require("path"));
    init_atomic_write();
    init_kernel();
    init_storage_roots();
    if (typeof module !== "undefined" && require.main === module && /^promote-upstream\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
      runPromoteUpstreamCli();
    }
  }
});

// src/domains/state/write-manifest.ts
var init_write_manifest = __esm({
  "src/domains/state/write-manifest.ts"() {
    init_detect();
    init_atomic_write();
    init_storage_roots();
  }
});

// src/domains/state/stack-scope.ts
var init_stack_scope = __esm({
  "src/domains/state/stack-scope.ts"() {
    init_kernel();
    init_frontmatter();
    init_storage_roots();
  }
});

// src/domains/state/process-liveness.ts
var PROCESS_STARTED_AT;
var init_process_liveness = __esm({
  "src/domains/state/process-liveness.ts"() {
    PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1e3);
  }
});

// src/domains/state/stable-lock.ts
var REPORTED_LOCK_REASONS, SLEEP_CELL;
var init_stable_lock = __esm({
  "src/domains/state/stable-lock.ts"() {
    init_process_liveness();
    REPORTED_LOCK_REASONS = Object.freeze([
      "unknown-holder",
      "other-host",
      "no-identity",
      "stuck-breaker"
    ]);
    SLEEP_CELL = new Int32Array(new SharedArrayBuffer(4));
  }
});

// src/domains/state/run-write-guard.ts
var WRITES_ALLOWED_AFTER_CLOSE;
var init_run_write_guard = __esm({
  "src/domains/state/run-write-guard.ts"() {
    init_kernel();
    init_stable_lock();
    WRITES_ALLOWED_AFTER_CLOSE = sealSet([
      "run.yaml",
      "logs/v1.4-events.jsonl",
      "binding.json",
      "disposition.json",
      "logs/.lock",
      "logs/.lock.exclusion",
      "logs/.lock.exclusion.break"
    ], "WRITES_ALLOWED_AFTER_CLOSE");
  }
});

// src/domains/state/run-locator.ts
var init_run_locator = __esm({
  "src/domains/state/run-locator.ts"() {
    init_storage_roots();
  }
});

// src/domains/state/index.ts
var init_state = __esm({
  "src/domains/state/index.ts"() {
    init_atomic_write();
    init_dependency_graph_reader();
    init_dependency_graph_schema();
    init_frontmatter();
    init_guild_discovery();
    init_guild_root();
    init_snapshot_digest();
    init_lane_run_paths();
    init_storage_artifact_registry();
    init_storage_fs();
    init_storage_janitor();
    init_storage_indexes();
    init_storage_layout();
    init_layout_activation();
    init_storage_policy();
    init_storage_roots();
    init_upgrade_glossary();
    init_upgrade_journal();
    init_upgrade_runner();
    init_upgrade_steps();
    init_upgrade_steps_v3();
    init_layout_v3();
    init_wiki_importance();
    init_detect();
    init_federated_query();
    init_promote_upstream();
    init_write_manifest();
    init_plugin_install_guard();
    init_stack_scope();
    init_stable_lock();
    init_process_liveness();
    init_run_write_guard();
    init_run_locator();
  }
});

// src/domains/config/provider-detect.ts
function resolveAuthorHost(host) {
  if (host === void 0 || host === "auto" || host === "") return "unknown";
  if (host.startsWith("antigravity")) return "antigravity";
  if (host.startsWith("claude")) return "claude";
  if (host.startsWith("codex")) return "codex";
  if (KNOWN_FAMILIES.has(host)) return host;
  return "unknown";
}
function probeAuth(spec, probe) {
  switch (spec.family) {
    case "codex":
      return probe.readStoredCodexAuth() || !!probe.readEnv("OPENAI_API_KEY");
    // (The `gemini` auth case was removed when Gemini was sunset 2026-06-14.)
    default:
      return false;
  }
}
function detectProviders(opts) {
  const probe = opts.probe ?? defaultProbeEnv(opts.cwd);
  const authorHost = resolveAuthorHost(opts.host);
  const declared = new Set(safe(() => probe.readCapabilityProviders(), []));
  const providers = PROVIDER_REGISTRY.map((spec) => {
    if (spec.kind === "host") {
      return {
        id: spec.id,
        kind: spec.kind,
        family: spec.family,
        detected: true,
        authed: false,
        // not an auth concept for the host itself
        selectable: false,
        // never a CROSS reviewer for a same-family author
        detail: "current author host"
      };
    }
    const byPlugin = spec.kind === "plugin-adapter" && safe(() => probe.readPluginAdapter(spec.id), false);
    const onPath = !!spec.bin && safe(() => probe.commandOnPath(spec.bin), false);
    const versionOk = onPath && safe(() => probe.probeVersion(spec.bin), false);
    const byManifest = declared.has(spec.id) || declared.has(spec.family);
    const detected = spec.kind === "plugin-adapter" ? byPlugin || byManifest : versionOk || byManifest;
    const authed = detected ? safe(() => probeAuth(spec, probe), false) : false;
    const selectable = spec.hasAdapter && detected && (!spec.requiresAuth || authed);
    const detail = describe(spec, { onPath, versionOk, byManifest, byPlugin, authed, selectable });
    return {
      id: spec.id,
      kind: spec.kind,
      family: spec.family,
      detected,
      authed,
      selectable,
      detail
    };
  });
  return {
    authorHost,
    // R3-F1: the field is NEVER dropped. The type requires `trust`, but a
    // plain-JS caller can still omit it — normalize that to "asserted" so an
    // omitted trust can never read as more trustworthy than a stated one.
    authorTrust: opts.trust ?? "asserted",
    providers
  };
}
function describe(spec, s) {
  const bits = [];
  if (s.byPlugin) bits.push(`native plugin adapter '${spec.id}' installed`);
  if (s.versionOk) bits.push(`${spec.bin} on PATH (version ok)`);
  else if (s.onPath) bits.push(`${spec.bin} on PATH (version probe failed)`);
  if (s.byManifest) bits.push("declared by capability.json manifest");
  if (!bits.length) bits.push("not detected");
  if (s.authed) bits.push("authed");
  if (!spec.hasAdapter) bits.push("detect-only (no adapter yet \u2014 not selectable)");
  else if (!s.selectable) bits.push("adapter present but not yet usable (detection/auth incomplete)");
  return bits.join("; ");
}
function recommendProvider(detection, resolvedReview) {
  if (resolvedReview.mode !== "cross") {
    return {
      recommended: null,
      reason: `review.mode=${resolvedReview.mode} \u2014 no cross-family recommendation needed`
    };
  }
  if (detection.authorHost === "unknown") {
    return {
      recommended: null,
      reason: "author host family is 'unknown' \u2014 cannot prove cross-family independence; identify the author host before recommending a cross-family reviewer"
    };
  }
  if (detection.authorTrust !== "verified") {
    return {
      recommended: null,
      reason: `author host identity '${detection.authorHost}' is not verified (trust: ${detection.authorTrust ?? "absent"}) \u2014 an asserted-only/unverified identity cannot prove cross-family independence until a native adapter/handshake verifies it`
    };
  }
  const ranked = rankReviewers(detection);
  if (ranked.length === 0) {
    return {
      recommended: null,
      reason: `no selectable different-family reviewer available for a ${detection.authorHost} author (pi/antigravity are detect-only until their adapters ship)`
    };
  }
  const top = ranked[0];
  const claudePref = detection.authorHost === "claude" && top.id === "codex-plugin" ? "claude author prefers the native Codex plugin adapter (codex:codex-rescue); " : "";
  return {
    recommended: top.id,
    reason: `${claudePref}recommended '${top.id}' \u2014 highest-ranked selectable ${top.family}-family reviewer`
  };
}
function rankReviewers(detection) {
  const candidates = detection.providers.filter(
    (p) => p.selectable && p.family !== detection.authorHost
  );
  const kindRank = { "plugin-adapter": 0, cli: 1, host: 2 };
  const regOrder = new Map(PROVIDER_REGISTRY.map((s, i) => [s.id, i]));
  return candidates.sort((a, b) => {
    const k = kindRank[a.kind] - kindRank[b.kind];
    if (k !== 0) return k;
    return (regOrder.get(a.id) ?? 99) - (regOrder.get(b.id) ?? 99);
  });
}
function defaultProbeEnv(cwd) {
  return {
    commandOnPath: (bin) => safe(() => {
      (0, import_child_process.execSync)(`command -v ${shellSafe(bin)}`, { stdio: "ignore" });
      return true;
    }, false),
    probeVersion: (bin) => safe(() => {
      (0, import_child_process.execSync)(`${shellSafe(bin)} --version`, { stdio: "ignore", timeout: 5e3 });
      return true;
    }, false),
    readStoredCodexAuth: () => safe(() => {
      const home = process.env["CODEX_HOME"] || path20.join(os2.homedir(), ".codex");
      const authFile = path20.join(home, "auth.json");
      const st = fs15.statSync(authFile);
      return st.isFile() && st.size > 0;
    }, false),
    readEnv: (name) => process.env[name],
    readCapabilityProviders: () => safe(() => readCapabilityManifests(cwd), []),
    readPluginAdapter: (adapterId) => (
      // The reference codex-plugin adapter (`codex:codex-rescue`) dispatches
      // through the codex binary, so in production its presence tracks the codex
      // CLI being installed. A future host could expose a richer plugin-registry
      // probe; this default is the best signal available without one.
      adapterId === "codex-plugin" ? safe(() => {
        (0, import_child_process.execSync)(`command -v codex`, { stdio: "ignore" });
        return true;
      }, false) : false
    )
  };
}
function readCapabilityManifests(cwd) {
  const hostsDir = hostCapabilityCacheDir(cwd);
  if (!fs15.existsSync(hostsDir)) return [];
  const out = /* @__PURE__ */ new Set();
  const walk = (dir) => {
    let entries;
    try {
      entries = fs15.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path20.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile() && e.name === "capability.json") {
        try {
          const m = JSON.parse(fs15.readFileSync(full, "utf8"));
          for (const key of ["provider", "id", "family"]) {
            if (typeof m[key] === "string") out.add(m[key]);
          }
          if (Array.isArray(m["providers"])) {
            for (const p of m["providers"]) if (typeof p === "string") out.add(p);
          }
        } catch {
        }
      }
    }
  };
  walk(hostsDir);
  return Array.from(out);
}
function safe(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
function shellSafe(bin) {
  if (!/^[A-Za-z0-9._-]+$/.test(bin)) {
    throw new Error(`refusing to probe unsafe binary name: ${bin}`);
  }
  return bin;
}
var import_child_process, fs15, os2, path20, PROVIDER_REGISTRY, KNOWN_FAMILIES;
var init_provider_detect = __esm({
  "src/domains/config/provider-detect.ts"() {
    import_child_process = require("child_process");
    fs15 = __toESM(require("fs"));
    os2 = __toESM(require("os"));
    path20 = __toESM(require("path"));
    init_host_registry();
    init_state();
    PROVIDER_REGISTRY = [
      // The author host itself — always "detected on the host", never a cross reviewer
      // for a same-family author (the AC-8 guard handles that).
      { id: "claude", kind: "host", family: "claude", hasAdapter: resultAdapterForFamily("claude"), requiresAuth: false },
      // Codex reference adapters (the only selectable cross reviewers today).
      { id: "codex-plugin", kind: "plugin-adapter", family: "codex", bin: "codex", hasAdapter: resultAdapterForFamily("codex"), requiresAuth: true },
      { id: "codex-cli", kind: "cli", family: "codex", bin: "codex", hasAdapter: resultAdapterForFamily("codex"), requiresAuth: true },
      // Detect-only until adapters ship (OD-6) — pi/antigravity rows carry result_adapter:false.
      // (The former `gemini-cli` provider was removed when Gemini was sunset 2026-06-14.)
      { id: "pi", kind: "cli", family: "pi", bin: "pi", hasAdapter: resultAdapterForFamily("pi"), requiresAuth: false },
      // VERIFIED on-host 2026-06-16: the Antigravity CLI is `agy` (1.0.8), not `antigravity` — detection must probe `agy` or it never finds the host.
      { id: "antigravity", kind: "cli", family: "antigravity", bin: "agy", hasAdapter: resultAdapterForFamily("antigravity"), requiresAuth: false }
    ];
    KNOWN_FAMILIES = /* @__PURE__ */ new Set([
      "claude",
      "codex",
      "pi",
      "antigravity"
    ]);
  }
});

// src/domains/config/session-context.ts
var init_session_context = __esm({
  "src/domains/config/session-context.ts"() {
    init_provider_detect();
    init_state();
  }
});

// src/domains/config/model-discovery-contract.ts
var FAILURE_REASONS;
var init_model_discovery_contract = __esm({
  "src/domains/config/model-discovery-contract.ts"() {
    init_session_context();
    FAILURE_REASONS = Object.freeze([
      "timeout_budget_exceeded",
      "parse_rejected",
      "io_unavailable",
      "tool_version_out_of_range",
      "subprocess_failed",
      "http_error",
      "auth_unavailable",
      "surface_absent"
    ]);
  }
});

// src/domains/security/safe-object.ts
var PROTO_POISON_KEYS;
var init_safe_object = __esm({
  "src/domains/security/safe-object.ts"() {
    init_kernel();
    PROTO_POISON_KEYS = sealSet(["__proto__", "prototype", "constructor"], "PROTO_POISON_KEYS");
  }
});

// src/domains/security/injection-guard.ts
var init_injection_guard = __esm({
  "src/domains/security/injection-guard.ts"() {
  }
});

// src/domains/security/authorization.ts
function buildTable() {
  const rows = [];
  for (const actor of ACTOR_KINDS) {
    for (const resource of RESOURCE_CLASSES) {
      rows.push({ id: `${actor}.${resource}.read`, actor, resource, operation: "read", cell: allow("reads are not governed by the table") });
      rows.push({ id: `${actor}.${resource}.write`, actor, resource, operation: "write", cell: WRITES[actor][resource] });
      const isTool = resource === "project_tool";
      rows.push({
        id: `${actor}.${resource}.call`,
        actor,
        resource,
        operation: "call",
        cell: isTool ? CALLS[actor] : deny("only project tools are called")
      });
      rows.push({
        id: `${actor}.${resource}.approve`,
        actor,
        resource,
        operation: "approve",
        cell: isTool ? APPROVE : deny("only project tools are approved")
      });
    }
  }
  return Object.freeze(rows.map((r) => Object.freeze(r)));
}
var ACTOR_KINDS, OPERATIONS, PREDICATES, AUTHORIZATION_SWITCHES, allow, ask, deny, allowIf, WRITES, CALLS, APPROVE, AUTHORIZATION_TABLE, BY_KEY, MACHINERY_AGENTS, LANE_ENV_VARS;
var init_authorization = __esm({
  "src/domains/security/authorization.ts"() {
    init_state();
    ACTOR_KINDS = Object.freeze(["lead", "lane", "machinery"]);
    OPERATIONS = Object.freeze(["read", "write", "call", "approve"]);
    PREDICATES = Object.freeze([
      "own_run",
      "own_lane_files",
      "machinery_contract",
      "context_manager_path",
      "not_tool_approval",
      "approval_pin_matches",
      "definition_lists_tool"
    ]);
    AUTHORIZATION_SWITCHES = Object.freeze({
      /** The lead writes the wiki only through the journaled wiki write (`wiki-write`, commitWikiPage). */
      lead_wiki_direct_write_deny: true
    });
    allow = (reason) => Object.freeze({ effect: "allow", reason });
    ask = (reason) => Object.freeze({ effect: "ask", reason });
    deny = (reason, sw) => Object.freeze({ effect: "deny", reason, ...sw ? { switch: sw } : {} });
    allowIf = (reason, ...predicates) => Object.freeze({ effect: "allow_if", predicates: Object.freeze(predicates), reason });
    WRITES = {
      lead: {
        wiki: deny("the lead writes the wiki only through the journaled wiki write (`wiki-write`, commitWikiPage)", "lead_wiki_direct_write_deny"),
        knowledge: allow("the lead writes candidates and memory"),
        definitions: allowIf("agents, skills and tools are written by the creation skills; a tool's approval is a person's step", "not_tool_approval"),
        run_record: allowIf("the lead writes its own run", "own_run"),
        run_artifact: allowIf("the lead writes its own run's evidence", "own_run"),
        config: ask("durable config changes are confirmed by the operator"),
        work_record: allow("the lead writes initiatives and analysis"),
        machine_local: allow("machine-local state is Guild's own"),
        project_tool: deny("a project tool is changed through its definition, not written directly")
      },
      lane: {
        wiki: deny("a lane worker may not write the wiki; it stages a candidate for the lead to promote (KTD35)"),
        knowledge: allow("a lane worker stages candidates and memory"),
        definitions: deny("a lane worker does not write agents, skills or tools"),
        run_record: allowIf("a lane worker writes only its own lane's files", "own_lane_files"),
        run_artifact: allowIf("a lane worker writes only its own lane's files", "own_lane_files"),
        config: deny("a lane worker does not change durable config"),
        work_record: allow("a lane worker may record its work"),
        machine_local: allow("machine-local state is Guild's own"),
        project_tool: deny("a project tool is changed through its definition, not written directly")
      },
      machinery: {
        wiki: deny("machinery agents never write the wiki"),
        knowledge: allowIf("machinery agents write knowledge only as their contract allows", "machinery_contract"),
        definitions: deny("machinery agents never write agents, skills or tools"),
        run_record: deny("machinery agents read the run record, never write it"),
        run_artifact: allowIf("machinery agents write run evidence only under context-manager's declared paths", "context_manager_path"),
        config: deny("machinery agents never change config"),
        work_record: allowIf("machinery agents write work records only as their contract allows", "machinery_contract"),
        machine_local: allow("machine-local state is Guild's own"),
        project_tool: deny("a project tool is changed through its definition, not written directly")
      }
    };
    CALLS = {
      lead: allowIf("the lead runs a project tool whose approval pin matches its definition", "approval_pin_matches"),
      lane: allowIf("a lane worker runs only pinned project tools its definition lists", "approval_pin_matches", "definition_lists_tool"),
      machinery: deny("machinery agents run no project tools")
    };
    APPROVE = deny("a tool's approval.json is written only by `guild tool approve`, run by a person at a terminal");
    AUTHORIZATION_TABLE = Object.freeze(buildTable());
    BY_KEY = new Map(AUTHORIZATION_TABLE.map((r) => [`${r.actor}|${r.resource}|${r.operation}`, r]));
    MACHINERY_AGENTS = Object.freeze(["advisor", "context-manager", "developer", "team-lead"]);
    LANE_ENV_VARS = Object.freeze(["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"]);
  }
});

// src/domains/security/redact-log.ts
var FIELD_SIZE_CAP_BYTES, TOKEN_SHAPE_PATTERNS, SENSITIVE_HOME_DIRS, REDACTABLE_FIELD_NAMES, REDACTABLE_FIELDS;
var init_redact_log = __esm({
  "src/domains/security/redact-log.ts"() {
    init_kernel();
    FIELD_SIZE_CAP_BYTES = 4 * 1024;
    TOKEN_SHAPE_PATTERNS = Object.freeze([
      Object.freeze(/Authorization:\s*Bearer\s+[A-Za-z0-9._\-+/=]+/g),
      Object.freeze(/\bBearer\s+[A-Za-z0-9._\-+/=]{16,}/g),
      Object.freeze(/\bsk-(ant-)?[A-Za-z0-9_-]{20,}/g),
      Object.freeze(/\bghp_[A-Za-z0-9]{36}\b/g),
      Object.freeze(/\bgh[suor]_[A-Za-z0-9]{36}\b/g),
      Object.freeze(/\bgithub_pat_[A-Za-z0-9_]{82}\b/g),
      Object.freeze(/\bxox[bp]-[A-Za-z0-9-]{10,}/g),
      Object.freeze(/\bAKIA[0-9A-Z]{16}\b/g),
      Object.freeze(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g),
      // Guild session tokens, by form, and the value given to --session.
      Object.freeze(/\bgst_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g),
      Object.freeze(/(?<=--session(?:=|\s+))(?!\x5BREDACTED)["']?[^\s"'\x5B]+/g)
    ]);
    SENSITIVE_HOME_DIRS = Object.freeze([
      ".claude",
      ".codex",
      ".ssh",
      ".aws",
      ".gnupg"
    ]);
    REDACTABLE_FIELD_NAMES = Object.freeze([
      "command_redacted",
      "result_excerpt_redacted",
      "payload_excerpt_redacted",
      "prompt_excerpt",
      "assumption_text",
      "result"
    ]);
    REDACTABLE_FIELDS = sealSet(REDACTABLE_FIELD_NAMES, "REDACTABLE_FIELDS");
  }
});

// src/domains/security/secrets.ts
var init_secrets = __esm({
  "src/domains/security/secrets.ts"() {
    init_redact_log();
  }
});

// src/domains/security/config.ts
var init_config = __esm({
  "src/domains/security/config.ts"() {
    init_state();
    init_state();
  }
});

// src/domains/security/events.ts
var SECURITY_EVENT_TYPES, KNOWN_GUILD_HOST_KINDS, KNOWN_GUILD_HOST_ID_SET;
var init_events = __esm({
  "src/domains/security/events.ts"() {
    init_state();
    init_redact_log();
    init_state();
    SECURITY_EVENT_TYPES = Object.freeze([
      "capability_scope_violation",
      "capability_scope_degrade",
      "bypass_permission_allowed",
      "mcp_description_mismatch",
      "mcp_description_unverifiable",
      "mcp_description_unpinned",
      "secret_scrub_failure",
      "injection_attempt_detected",
      "secret_scrub_blocked",
      "recall_quarantine",
      "dispatch_attribution_missing",
      "backend_degradation",
      "tier_dispatch_untiered",
      "harvest_promoted",
      "harvest_refused",
      "playbook_auto_replace",
      "wiki_cas_conflict",
      "harvest_reverted",
      "lane_wiki_write_refused",
      "queue_drain_refused"
    ]);
    KNOWN_GUILD_HOST_KINDS = Object.freeze([
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector"
    ]);
    KNOWN_GUILD_HOST_ID_SET = new Set(KNOWN_GUILD_HOST_KINDS);
  }
});

// src/domains/security/secret-patterns.ts
var SECRET_PATTERNS;
var init_secret_patterns = __esm({
  "src/domains/security/secret-patterns.ts"() {
    SECRET_PATTERNS = Object.freeze([
      // NOTE: labels deliberately drop the `=` so the redaction replacement
      // (e.g. `<REDACTED:password-assignment>`) cannot itself re-match the pattern
      // on a subsequent scrub pass. Idempotency depends on this — every label below
      // is checked against every pattern above it, and none re-matches.
      Object.freeze([Object.freeze(/password\s*=\s*["']?[^\s"']{6,}/), "password-assignment"]),
      Object.freeze([Object.freeze(/api_key\s*=\s*["']?[^\s"']{6,}/i), "api_key-assignment"]),
      Object.freeze([Object.freeze(/secret\s*=\s*["']?[^\s"']{8,}/i), "secret-assignment"]),
      Object.freeze([Object.freeze(/AKIA[0-9A-Z]{16}/), "AWS access key"]),
      Object.freeze([Object.freeze(/AIza[0-9A-Za-z_-]{35}/), "GCP API key"]),
      Object.freeze([Object.freeze(/ghp_[0-9A-Za-z]{36}/), "GitHub personal access token"]),
      Object.freeze([Object.freeze(/ghs_[0-9A-Za-z]{36}/), "GitHub server token"]),
      Object.freeze([Object.freeze(/-----BEGIN (?:RSA |EC )?PRIVATE KEY/), "PEM private key block"]),
      // ── Provider credential / bearer-token forms (T6B-R1-B1) ─────────────────
      // Round-1 review proved the list above blind to the shapes an inspection
      // surface is most likely to echo out of a persisted artifact: an
      // `Authorization: Bearer …` header, a `sk-…` provider key, and the
      // `<something>_token = …` assignment family. A display surface that renders
      // a persisted evidence string verbatim leaked all three past the applier.
      //
      // Every pattern is anchored on the CREDENTIAL PREFIX (not on entropy) so it
      // stays specific, and each replacement label is inert against every pattern
      // in this list (no whitespace/`:`/`=` follows the trigger word in a label),
      // which is what keeps `redact` idempotent.
      Object.freeze([Object.freeze(/\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/i), "bearer-token"]),
      Object.freeze([Object.freeze(/\bauthorization\s*:\s*["']?[A-Za-z0-9._~+/=-]{12,}/i), "authorization-header"]),
      Object.freeze([Object.freeze(/\b(?:auth|access|refresh|id|api|bearer|session)[-_]?token\s*[:=]\s*["']?[^\s"',]{8,}/i), "token-assignment"]),
      // OpenAI/Anthropic-style provider keys: sk-…, sk-proj-…, sk-ant-….
      Object.freeze([Object.freeze(/\bsk-[A-Za-z0-9_-]{12,}/), "provider-api-key"]),
      Object.freeze([Object.freeze(/\bxox[abprs]-[A-Za-z0-9-]{10,}/), "Slack token"]),
      Object.freeze([Object.freeze(/\bgh[uor]_[0-9A-Za-z]{36}/), "GitHub token"]),
      Object.freeze([Object.freeze(/\bglpat-[0-9A-Za-z_-]{20}/), "GitLab personal access token"]),
      Object.freeze([Object.freeze(/\bnpm_[0-9A-Za-z]{36}/), "npm token"]),
      Object.freeze([Object.freeze(/\bhf_[0-9A-Za-z]{34}/), "HuggingFace token"]),
      // ── Personally identifying forms retained by public evidence projections ─
      // Task objectives and handoff prose are operator-authored and can contain
      // direct contact details or tenant identifiers. Those artifacts are copied
      // into migration evidence, so the share scrubber must recognize them before
      // publication. Keep the patterns prefix-shaped and their labels inert so the
      // redaction remains deterministic and idempotent.
      Object.freeze([Object.freeze(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i), "email-address"]),
      Object.freeze([Object.freeze(/\b(?:acct|cus|cust|usr)_[A-Za-z0-9][A-Za-z0-9_-]{4,}\b/i), "customer-identifier"]),
      Object.freeze([Object.freeze(/\b(?:customer|account|user)[_-]?id\s*[:=]\s*["']?[A-Za-z0-9][A-Za-z0-9._-]{3,}/i), "customer-identifier"]),
      // Guild session tokens: matched on their fixed form alone, so neither the
      // long-hex exemption nor an entropy heuristic decides them. The value after
      // --session is matched too, whatever it looks like.
      Object.freeze([Object.freeze(/\bgst_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/), "Guild session token"]),
      Object.freeze([Object.freeze(/--session(?:=|\s+)(?!<REDACTED)["']?[^\s"'<]+/), "Guild session argument"]),
      // High-entropy string heuristic: 40+ hex chars (SHA-like)
      Object.freeze([Object.freeze(/\b[0-9a-f]{40,}\b/), "high-entropy hex string (potential secret)"])
    ]);
  }
});

// src/domains/security/scrub-redact.ts
var init_scrub_redact = __esm({
  "src/domains/security/scrub-redact.ts"() {
    init_secret_patterns();
    init_state();
  }
});

// src/domains/security/share-set.ts
var path21, SHARED_SCRUBBED_NAMES, CANONICAL_RUN_LOG, UNSHARED_RUN_CONTAINERS;
var init_share_set = __esm({
  "src/domains/security/share-set.ts"() {
    path21 = __toESM(require("path"));
    init_kernel();
    init_scrub_redact();
    SHARED_SCRUBBED_NAMES = sealSet([
      "verify.md",
      "review.md",
      "provenance.json",
      "summary.md",
      "run.yaml",
      "run-meta.json",
      "run-state.json",
      // 3.4.0 lifetime and gate records: what a shared run concluded, and from what.
      "disposition.json",
      "transitions.jsonl",
      "assumptions.md"
    ], "SHARED_SCRUBBED_NAMES");
    CANONICAL_RUN_LOG = path21.join("logs", "v1.4-events.jsonl");
    UNSHARED_RUN_CONTAINERS = sealSet(["_failed-start", "_archive"], "UNSHARED_RUN_CONTAINERS");
  }
});

// src/domains/security/prose-scrub.ts
var PROSE_SECRET_LABELS, TOKEN_SHAPE_EXTRAS, PROSE_CREDENTIAL_PATTERNS, PROSE_WRITE_TOOLS;
var init_prose_scrub = __esm({
  "src/domains/security/prose-scrub.ts"() {
    init_kernel();
    init_secret_patterns();
    init_redact_log();
    init_share_set();
    PROSE_SECRET_LABELS = /* @__PURE__ */ new Set([
      "password-assignment",
      "api_key-assignment",
      "secret-assignment",
      "AWS access key",
      "GCP API key",
      "GitHub personal access token",
      "GitHub server token",
      "PEM private key block",
      "bearer-token",
      "provider-api-key",
      "Slack token",
      "GitHub token",
      "GitLab personal access token",
      "npm token",
      "HuggingFace token",
      "Guild session token",
      "Guild session argument"
    ]);
    TOKEN_SHAPE_EXTRAS = [
      ["\\bgithub_pat_", "GitHub fine-grained token"],
      ["\\beyJ", "JWT"]
    ];
    PROSE_CREDENTIAL_PATTERNS = deepFreeze([
      // The canonical password form is case-sensitive; prose also catches `PASSWORD=`.
      ...SECRET_PATTERNS.filter(([, label]) => PROSE_SECRET_LABELS.has(label)).map(
        ([re, label]) => re.flags.includes("i") ? [re, label] : Object.freeze([new RegExp(re.source, re.flags + "i"), label])
      ),
      ...TOKEN_SHAPE_EXTRAS.flatMap(
        ([prefix, label]) => TOKEN_SHAPE_PATTERNS.filter((re) => re.source.startsWith(prefix)).map(
          (re) => Object.freeze([re, label])
        )
      )
    ]);
    PROSE_WRITE_TOOLS = sealSet(["Write", "Edit", "MultiEdit"]);
  }
});

// src/domains/security/scrubbed-write.ts
var init_scrubbed_write = __esm({
  "src/domains/security/scrubbed-write.ts"() {
    init_secrets();
    init_config();
    init_events();
    init_prose_scrub();
    init_state();
  }
});

// src/domains/security/d5-permission-content.ts
var init_d5_permission_content = __esm({
  "src/domains/security/d5-permission-content.ts"() {
  }
});

// src/domains/security/ingest-pause.ts
var init_ingest_pause = __esm({
  "src/domains/security/ingest-pause.ts"() {
    init_state();
  }
});

// src/domains/security/privileged-actions.ts
var RELEASE_LIKE_ROOTS, RELEASE_LIKE_TOKENS, PRIVILEGED_ROOTS, PRIVILEGED_TOKENS;
var init_privileged_actions = __esm({
  "src/domains/security/privileged-actions.ts"() {
    RELEASE_LIKE_ROOTS = Object.freeze(["release", "publish", "deploy", "rollout"]);
    RELEASE_LIKE_TOKENS = Object.freeze(["ship", "merge", "promote"]);
    PRIVILEGED_ROOTS = Object.freeze(["permission", "credential", "secret", "privilege", "sudo"]);
    PRIVILEGED_TOKENS = Object.freeze(["grant", "grants", "admin"]);
  }
});

// src/domains/security/tool-manifest.ts
var EMPTY_SCHEMA;
var init_tool_manifest = __esm({
  "src/domains/security/tool-manifest.ts"() {
    init_state();
    EMPTY_SCHEMA = Object.freeze({ type: "object", properties: Object.freeze({}), required: Object.freeze([]) });
  }
});

// src/domains/security/tool-approval.ts
var init_tool_approval = __esm({
  "src/domains/security/tool-approval.ts"() {
    init_kernel();
    init_tool_manifest();
  }
});

// src/domains/security/tool-sandbox.ts
function realAbsolute(p) {
  const abs = path22.resolve(p);
  try {
    return fs16.realpathSync(abs);
  } catch {
    const parent = path22.dirname(abs);
    return parent === abs ? abs : path22.join(realAbsolute(parent), path22.basename(abs));
  }
}
function interpreterPrefix(argv) {
  const first = argv[0];
  if (first === void 0 || !path22.isAbsolute(first)) return null;
  return path22.dirname(path22.dirname(realAbsolute(first)));
}
function sbString(p) {
  return `"${p.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
function seatbeltProfile(spec) {
  const prefix = interpreterPrefix(spec.argv);
  const reads = [...DARWIN_RUNTIME_READ, ...prefix ? [prefix] : [], ...spec.readPaths, ...spec.writePaths].map(realAbsolute);
  const writes = spec.writePaths.map(realAbsolute);
  const rules = [
    "(version 1)",
    "(allow default)",
    // Reads: nothing but the runtime and what was declared. Metadata (stat) stays
    // open so path resolution works; file contents do not.
    '(deny file-read* (subpath "/"))',
    "(allow file-read-metadata)",
    `(allow file-read* (literal "/") ${reads.map((p) => `(subpath ${sbString(p)})`).join(" ")})`,
    '(deny file-write* (subpath "/"))',
    `(allow file-write* (literal "/dev/null") (literal "/dev/tty") ${writes.map((p) => `(subpath ${sbString(p)})`).join(" ")})`
  ];
  if (spec.network === "none") rules.push("(deny network*)");
  return rules.join("\n");
}
function findOnPath(name) {
  for (const dir of (process.env["PATH"] ?? "").split(path22.delimiter).filter(Boolean)) {
    const p = path22.join(dir, name);
    try {
      if ((fs16.statSync(p).mode & 73) !== 0) return p;
    } catch {
    }
  }
  return null;
}
function bubblewrapUsable() {
  if (bwrapUsable !== void 0) return bwrapUsable;
  const bin = process.platform === "linux" ? findOnPath("bwrap") : null;
  bwrapUsable = bin !== null && (0, import_node_child_process.spawnSync)(bin, ["--unshare-all", "--die-with-parent", "--ro-bind", "/", "/", "true"], { stdio: "ignore", timeout: 1e4 }).status === 0;
  return bwrapUsable;
}
function bubblewrapArgs(spec) {
  const args = ["--unshare-all", "--die-with-parent", "--new-session"];
  if (spec.network === "allow") args.push("--share-net");
  for (const p of LINUX_RUNTIME_READ) args.push("--ro-bind-try", p, p);
  args.push("--proc", "/proc", "--dev", "/dev");
  const prefix = interpreterPrefix(spec.argv);
  if (prefix) args.push("--ro-bind-try", prefix, prefix);
  for (const p of spec.readPaths.map(realAbsolute)) args.push("--ro-bind-try", p, p);
  for (const p of spec.writePaths.map(realAbsolute)) args.push("--bind-try", p, p);
  const cwd = realAbsolute(spec.cwd);
  args.push("--dir", cwd, "--remount-ro", "/", "--chdir", cwd, "--");
  return args;
}
var import_node_child_process, fs16, path22, SEATBELT_BIN, DARWIN_RUNTIME_READ, seatbeltProvider, LINUX_RUNTIME_READ, bwrapUsable, bubblewrapProvider, HOST_SANDBOX_LAUNCHERS, SANDBOX_PROVIDERS;
var init_tool_sandbox = __esm({
  "src/domains/security/tool-sandbox.ts"() {
    import_node_child_process = require("node:child_process");
    fs16 = __toESM(require("node:fs"));
    path22 = __toESM(require("node:path"));
    init_tool_approval();
    SEATBELT_BIN = "/usr/bin/sandbox-exec";
    DARWIN_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/System", "/Library", "/private/etc", "/dev", "/opt/homebrew"];
    seatbeltProvider = Object.freeze({
      id: "seatbelt",
      available: () => process.platform === "darwin" && fs16.existsSync(SEATBELT_BIN),
      wrap: (spec) => ({ argv: [SEATBELT_BIN, "-p", seatbeltProfile(spec), ...spec.argv] })
    });
    LINUX_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/etc"];
    bubblewrapProvider = Object.freeze({
      id: "bubblewrap",
      available: bubblewrapUsable,
      wrap: (spec) => ({ argv: [findOnPath("bwrap") ?? "bwrap", ...bubblewrapArgs(spec), ...spec.argv] })
    });
    HOST_SANDBOX_LAUNCHERS = Object.freeze([]);
    SANDBOX_PROVIDERS = Object.freeze([bubblewrapProvider, seatbeltProvider]);
  }
});

// src/domains/security/tool-guard.ts
var init_tool_guard = __esm({
  "src/domains/security/tool-guard.ts"() {
  }
});

// src/domains/security/knowledge-egress.ts
var EGRESS_SENSITIVITY_ORDER;
var init_knowledge_egress = __esm({
  "src/domains/security/knowledge-egress.ts"() {
    init_scrub_redact();
    EGRESS_SENSITIVITY_ORDER = Object.freeze(["public", "internal", "confidential", "restricted"]);
  }
});

// src/domains/security/index.ts
var init_security = __esm({
  "src/domains/security/index.ts"() {
    init_safe_object();
    init_injection_guard();
    init_authorization();
    init_scrubbed_write();
    init_prose_scrub();
    init_redact_log();
    init_share_set();
    init_scrub_redact();
    init_secret_patterns();
    init_events();
    init_d5_permission_content();
    init_ingest_pause();
    init_privileged_actions();
    init_config();
    init_secrets();
    init_tool_manifest();
    init_tool_approval();
    init_tool_sandbox();
    init_tool_guard();
    init_knowledge_egress();
  }
});

// src/domains/config/native-config-parser.ts
var init_native_config_parser = __esm({
  "src/domains/config/native-config-parser.ts"() {
    init_security();
  }
});

// src/domains/config/config-defaults.ts
function isCanonicalRoleSlug(v) {
  return typeof v === "string" && v.length > 0 && v.length <= CAPABILITY_ROLE_SLUG_MAX_LEN && !CONTROL_CHARS.test(v) && ROLE_SLUG.test(v);
}
function roleSlugDedupKey(slug) {
  return slug.toLowerCase();
}
function isValidCapabilityValue(key, value) {
  switch (key) {
    case "capability.resolver_mode":
      return CAPABILITY_RESOLVER_MODES.includes(value);
    case "capability.auto_create_policy":
      return CAPABILITY_AUTO_CREATE_POLICIES.includes(value);
    case "capability.suggestion_budget":
      return typeof value === "number" && Number.isInteger(value) && value >= CAPABILITY_SUGGESTION_BUDGET_MIN && value <= CAPABILITY_SUGGESTION_BUDGET_MAX;
    case "capability.starter_roles": {
      if (!Array.isArray(value)) return false;
      const seen = /* @__PURE__ */ new Set();
      for (const entry of value) {
        if (!isCanonicalRoleSlug(entry)) return false;
        const key2 = roleSlugDedupKey(entry);
        if (seen.has(key2)) return false;
        seen.add(key2);
      }
      return true;
    }
    default:
      return void 0;
  }
}
var DEFAULT_ESCALATION_MARKERS, NON_INHERITABLE_KEYS, LOG_ROTATION_THRESHOLD_BYTES, SIDECAR_MAX_BYTES, CAPABILITY_RESOLVER_MODES, CAPABILITY_AUTO_CREATE_POLICIES, CAPABILITY_RESOLVER_MODE_AFTER_F7, CAPABILITY_RESOLVER_MODE_DEFAULT, CAPABILITY_SUGGESTION_BUDGET_MIN, CAPABILITY_SUGGESTION_BUDGET_MAX, CAPABILITY_ROLE_SLUG_MAX_LEN, ROLE_SLUG, CONTROL_CHARS, DEFAULTS;
var init_config_defaults = __esm({
  "src/domains/config/config-defaults.ts"() {
    init_kernel();
    DEFAULT_ESCALATION_MARKERS = Object.freeze([
      "I'm not sure",
      "unclear",
      "cannot determine",
      "I don't know",
      "ambiguous",
      "uncertain",
      "not enough information"
    ]);
    NON_INHERITABLE_KEYS = sealSet([
      "initiative_default",
      // OD-1: attach-to-wrong-initiative risk
      "workspace"
      // workspace.mode is root-detection-only
    ], "NON_INHERITABLE_KEYS");
    LOG_ROTATION_THRESHOLD_BYTES = 10 * 1024 * 1024;
    SIDECAR_MAX_BYTES = 1024 * 1024;
    CAPABILITY_RESOLVER_MODES = Object.freeze([
      "legacy",
      "observe",
      "shadow",
      "project-local",
      "strict"
    ]);
    CAPABILITY_AUTO_CREATE_POLICIES = Object.freeze(["never", "on_approval"]);
    CAPABILITY_RESOLVER_MODE_AFTER_F7 = "observe";
    CAPABILITY_RESOLVER_MODE_DEFAULT = CAPABILITY_RESOLVER_MODE_AFTER_F7;
    CAPABILITY_SUGGESTION_BUDGET_MIN = 0;
    CAPABILITY_SUGGESTION_BUDGET_MAX = 4;
    CAPABILITY_ROLE_SLUG_MAX_LEN = 64;
    ROLE_SLUG = /^[a-z0-9][a-z0-9._-]*$/;
    CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
    DEFAULTS = deepFreeze({
      rigor: "standard",
      auto_approve: [],
      review: "local",
      host: "auto",
      /**
       * rf-wi-01 (v23x-deferred-followups G1) — the sanctioned P1-L10 host-autonomy
       * override (host_mode × guild_gates orthogonality invariant, permission-policy-schema.ts).
       * null (default) = no override; the host's own default ("ask", lifted to "bypass_all" for
       * unattended team panes per issue #54) applies. NOT under `security.` — the #54 lane
       * explicitly reverted an ad-hoc `security.host_mode` key because it bypassed this schema;
       * this top-level placement (sibling of the `host` dispatch selector) is the registered
       * replacement. One of only three keys ever legitimately null-typed at the top level.
       */
      host_mode: null,
      roles: { host: null, advisory: null, adversarial: null },
      host_profiles: {},
      initiative_default: null,
      index: "auto",
      record_status_runs: true,
      codex_skip_enforcement: "warn",
      agent_mode: "auto",
      workspace: { mode: "auto" },
      models: {
        enabled: true,
        // G4b (host-reachability): every host in the registry's HOST_IDS gets an
        // explicit tier slot — NOT generated by importing HOST_IDS here (this file's
        // own contract, stated in the module doc comment above, is to stay free of
        // internal runtime imports so core settings code can load it before the
        // host-runtime layer). The literal key set below IS the full 16-id HOST_IDS
        // roster (host-registry-schema.ts) enumerated by hand; a test
        // (scripts/lib/config-defaults-tiers-host-ids.test.ts) asserts the two
        // stay in sync so this can never silently drift again the way it had (7 of
        // 16 hosts were missing a slot before this fix). Only claude-code-cli has a
        // non-null model — every other host's registry row carries `models.<tier>.model:
        // null` (no Guild-mapped model), so `null` here is the HONEST default, not a
        // gap (see tier-defaults.ts's `tierDefaults()` for the runtime-computed
        // equivalent this static scaffold mirrors).
        tiers: {
          cheap: { "claude-code-cli": "haiku", "codex-cli": null, "pi-cli": null, "antigravity-cli": null, "agents-file": null, "claude-code-app": null, "claude-code-web": null, "codex-app": null, "claude-ai-connector": null, cursor: null, "github-copilot": null, opencode: null, "rovo-dev": null, kiro: null, qoder: null, trae: null, "gemini-cli": null, "devin-desktop": null, "factory-droid": null, "qwen-code": null, cline: null, amp: null, goose: null, aider: null },
          mid: { "claude-code-cli": "sonnet", "codex-cli": null, "pi-cli": null, "antigravity-cli": null, "agents-file": null, "claude-code-app": null, "claude-code-web": null, "codex-app": null, "claude-ai-connector": null, cursor: null, "github-copilot": null, opencode: null, "rovo-dev": null, kiro: null, qoder: null, trae: null, "gemini-cli": null, "devin-desktop": null, "factory-droid": null, "qwen-code": null, cline: null, amp: null, goose: null, aider: null },
          powerful: { "claude-code-cli": "opus", "codex-cli": null, "pi-cli": null, "antigravity-cli": null, "agents-file": null, "claude-code-app": null, "claude-code-web": null, "codex-app": null, "claude-ai-connector": null, cursor: null, "github-copilot": null, opencode: null, "rovo-dev": null, kiro: null, qoder: null, trae: null, "gemini-cli": null, "devin-desktop": null, "factory-droid": null, "qwen-code": null, cline: null, amp: null, goose: null, aider: null }
        },
        scoreWeights: {
          workType: 0,
          blastRadius: 1,
          dependsOn: 1,
          security: 1,
          priorEscalation: 1
        },
        thresholds: { mid: 1, powerful: 3 },
        advisorRounds: 2,
        escalationMarkers: DEFAULT_ESCALATION_MARKERS,
        recallBeforeRead: true,
        recallScoreThreshold: 0.4,
        structuredOutputRequired: true,
        cacheTTL: { coordinator: "1h", leaf: "5m" },
        importanceGate: 3,
        compositeRecall: true,
        importanceAtIngest: true,
        ingestSimilarityGate: 0.8,
        shortOutputThreshold: {},
        knowledge: {
          maxDepth: 8,
          maxBranching: 12,
          minTopicImportance: 0.4,
          relMinConf: 0.5,
          maxFiles: 3e3,
          maxTokens: 1e6,
          batchSize: 20
        }
      },
      security: {
        bypass_permissions_policy: "audit"
      },
      secrets_policy: {
        env_allowlist: [],
        redaction_patterns: [],
        fail_mode_durable: "closed",
        fail_mode_telemetry: "open"
      },
      mcp: {
        tool_description_hashes: {},
        stdio_available: true,
        http_available: false,
        bridge_package: null
      },
      /**
       * Project-capability localization (spec S5; decisions cap-loc-D04 new-install
       * policy, cap-loc-D03 migration window). Closes audit gaps D12 (no config keys
       * existed), F3 (resolver-mode ownership undefined) and F10 (budget "3–4").
       *
       * These keys select WHICH DEFINITIONS RESOLVE — they are deliberately NOT
       * security-sensitive (`isSecuritySensitiveKey` matches none of them, correctly).
       * What a lane may DO stays with `capability_scope` and the permission keys.
       *
       * Scope is `project` for all four, which is what the CONFIG_SCHEMA generator
       * already emits unconditionally — capability ownership is per project by
       * definition (the umbrella and each child answer "what roles do I need"
       * independently, and D03 has the four repos migrating at different rates). Per
       * S5 spec-call #2, per-key `scope` is NOT introduced here: the right values fall
       * out with zero generator change, and adding it would touch every existing key.
       */
      capability: {
        /**
         * Which resolver mode this project is in on D03's migration ladder. Config
         * records WHERE WE ARE, never WHETHER WE MAY MOVE — advance conditions are
         * gate criteria the initiative evaluates, and a mode change is a deliberate
         * write.
         *
         * DEFAULT IS `observe` (D04), unlocked by F7 landing — see
         * CAPABILITY_RESOLVER_MODE_DEFAULT above for what would revert it. Never
         * silently defaulted: an unset value resolves with provenance `default`, so
         * `config show --sources` shows it was never chosen.
         */
        resolver_mode: CAPABILITY_RESOLVER_MODE_DEFAULT,
        /**
         * Max capability proposals surfaced per project (D04/F10: fixed at 4, not
         * "3–4"). Range [0, 4] — the same ceiling S1's profile validator enforces, so
         * the two cannot disagree. 0 is legal: "profile but never propose".
         */
        suggestion_budget: 4,
        /**
         * Roles a new install starts with. EMPTY BY DESIGN — a non-empty default would
         * ship a roster, which is precisely what localization exists to stop. Empty ⇒
         * Learn proposes.
         */
        starter_roles: [],
        /** Whether an approved proposal may auto-advance the resolver mode (D04). */
        auto_create_policy: "on_approval"
      },
      statusline: false,
      adversarial_review_provider: "auto",
      loops: null,
      loop_cap: 16,
      codex_cap: 5,
      // Run and memory lifetimes (lifetime-policy.ts). memory_delete_days null never deletes.
      lifetime: {
        idle_minutes: 120,
        abandon_days: 14,
        archive_days: 30,
        memory_archive_days: 90,
        memory_delete_days: null
      },
      // Knowledge store query sizes (knowledge-policy.ts): hits a query returns when
      // its caller names no limit, and hits the intake block cites.
      knowledge: {
        query_limit: 10,
        intake_limit: 5
      },
      // Which runtime the hook launcher uses (hooks/guild-hook.sh): auto runs Bun
      // when it is on PATH, else Node; always needs Bun; never always runs Node.
      // GUILD_HOOK_RUNTIME=node|bun overrides it.
      runtime: {
        bun: "auto"
      },
      // Embeddings for recall.backend: hybrid (embeddings-policy.ts). provider none
      // embeds nothing; a call leaves only for a destination in consented_destinations.
      embeddings: {
        provider: "none",
        endpoint: "",
        model: "",
        api_key_env: "GUILD_EMBEDDINGS_API_KEY",
        max_sensitivity: "internal",
        consented_destinations: []
      },
      // Team store (remote-store-policy.ts). provider none queries local data only;
      // nothing is uploaded or searched remotely unless url is in consented_destinations.
      // retention_seconds must be at least ten times query_deadline_ms.
      remote_store: {
        provider: "none",
        url: "",
        namespace: "",
        repo_id: "",
        user: "",
        credential_env: "GUILD_REMOTE_STORE_TOKEN",
        query_deadline_ms: 3e4,
        retention_seconds: 3600,
        max_sensitivity: "internal",
        consented_destinations: []
      },
      // guild.model_policy.v2 (dynamic-host-model-routing T5): durable operator model
      // routing intent. null = not configured — v2 routing stays off and the legacy
      // tier maps drive generic preferences for the §6 migration window. When set, the
      // object must pass the §5 closed-key validator (config-cli validateModelPolicy).
      model_policy: null,
      defaults: {
        auto_learn: false,
        adversarial: "on",
        team: { size: null, always_include: [] },
        review_workflow: "standard",
        skill_policy: "standard",
        gates: { auto_approve: [] },
        wiki: { share_mode: "team", autopromote: true },
        quality: { budget: { per_class_minutes: 10, total_minutes: 30 } },
        reporting: "standard",
        index: {
          enabled: true,
          kg_node_threshold: 2e3,
          kg_size_threshold_mb: 1,
          links_edge_threshold: 2e3,
          runs_threshold: 20,
          wiki_file_threshold: 500
        },
        cross_host: { enabled: false, hosts: {}, fallback_to_claude: true },
        retry: { max_attempts: 1, backoff: "exponential" },
        resume: { enabled: true },
        heartbeat_timeout_ms: 6e5,
        capability_manifest_ttl_s: 3600,
        // plugin-update-lifecycle G1 AC-6: update-signal behavior. `notify` prints
        // the SessionStart signal; `auto` additionally stages the host apply path;
        // `off` silences everything. cadence_hours bounds the ls-remote cache TTL.
        update: { mode: "notify", cadence_hours: 24 },
        allowed_tools: [],
        /**
         * rf-wi-01 (G1) — registers the guard hooks/lib/lean-lead-guard.ts already reads
         * tolerantly. enabled: advisory master toggle. hands_on_edit_threshold: direct lead
         * Edit/Write ops before the inline-shortcut-expired advisory fires (SKILL.md
         * "Inline shortcut under high autonomy").
         */
        lean_lead: { enabled: true, hands_on_edit_threshold: 8 },
        /**
         * rf-wi-01 (G1) — registers the guard hooks/lib/lifecycle-gate.ts already reads
         * tolerantly. enabled: master toggle. adhoc_activity_threshold: ad-hoc (non-skill)
         * activity count before the lifecycle gate advisory fires.
         */
        lifecycle_gate: { enabled: true, adhoc_activity_threshold: 20 },
        /**
         * Issue #93 — dispatch-safety knobs for the #56 backend-degradation guard
         * (hooks/lib/backend-degradation.ts).
         *
         * `block_unmarked_lanes` engages STRICT mode: a Guild lane dispatch carrying
         * NO structured producer marker (`prompt_only` evidence — the hand-rolled
         * `Agent()` drift shape) becomes BLOCKABLE instead of merely recorded. It
         * also denies, in every agent_mode, a lane whose env carries lane carriers
         * but no `GUILD_DISPATCH_PRODUCER` marker (`carrier_only`, #144).
         *
         * DEFAULT IS `false` ON PURPOSE, and that is load-bearing rather than
         * timidity. `classifyLaneEvidence` grades a fully-substituted lane brief that
         * was merely QUOTED in a prompt as `prompt_only` too — by text it is
         * indistinguishable from the real dispatch (backend-degradation.ts's
         * lane-brief signature note, adversarial review round 3). So strict mode
         * trades the no-false-positive-on-a-quoted-brief invariant for tighter drift
         * coverage, which is an operator's call to make, never a shipped default.
         *
         * PR #85 (G3) shipped this rung as the env flag `GUILD_BLOCK_UNMARKED_LANES`
         * only, deliberately deferring schema registration to avoid colliding with
         * rf-wi-01's closed-schema work. That work landed (PR #87), so this is the
         * promised followup: the key is now discoverable and validated, and the env
         * var survives as a per-session OVERRIDE (both directions) on top of it.
         */
        dispatch: { block_unmarked_lanes: false }
      }
    });
  }
});

// src/domains/config/policy-keys.ts
function canonicalPolicyKey(dotted) {
  return POLICY_KEY_ALIASES[dotted] ?? dotted;
}
function isPolicyKey(dotted) {
  return BY_KEY2.has(canonicalPolicyKey(dotted));
}
function policyKeySpec(dotted) {
  return BY_KEY2.get(canonicalPolicyKey(dotted));
}
function policyDefaults() {
  const out = {};
  for (const spec of POLICY_KEYS) setByPath2(out, spec.key, spec.default);
  return out;
}
function matchesHostFamily(text) {
  for (const fam of HOST_FAMILY_TOKENS) {
    if (new RegExp(`(^|[^a-z0-9])${fam}([^a-z0-9]|$)`, "i").test(text)) return fam;
  }
  return null;
}
function matchesModelName(text) {
  for (const re of MODEL_NAME_PATTERNS) {
    const m = re.exec(text);
    if (m) return m[0];
  }
  return null;
}
function findHostIdentity(key, value, knownHostIds = []) {
  for (const re of INVENTORY_KEY_PATTERNS) {
    if (re.test(key)) return { kind: "model-inventory", key, token: key };
  }
  const segments = key.split(".");
  for (const seg of segments) {
    if (MODEL_FAMILY_TOKENS.includes(seg.toLowerCase())) continue;
    const fam = matchesHostFamily(seg);
    if (fam) return { kind: "host-family", key, token: fam };
    if (knownHostIds.some((h) => h.toLowerCase() === seg.toLowerCase())) {
      return { kind: "host-id", key, token: seg };
    }
    const model = matchesModelName(seg);
    if (model) return { kind: "model-name", key, token: model };
  }
  if (typeof value === "string") {
    const model = matchesModelName(value);
    if (model) return { kind: "model-name", key, token: model };
    if (knownHostIds.some((h) => h.toLowerCase() === value.toLowerCase())) {
      return { kind: "host-id", key, token: value };
    }
    if (!MODEL_FAMILY_TOKENS.includes(value.toLowerCase())) {
      const fam = matchesHostFamily(value);
      if (fam) return { kind: "host-family", key, token: fam };
    }
  }
  return null;
}
function scanHostIdentity(obj, knownHostIds = [], prefix = "") {
  const out = [];
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => {
      out.push(...scanHostIdentity(item, knownHostIds, `${prefix}[${i}]`));
    });
    return out;
  }
  if (obj === null || typeof obj !== "object") {
    const hit = findHostIdentity(prefix, obj, knownHostIds);
    if (hit) out.push(hit);
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const dotted = prefix === "" ? k : `${prefix}.${k}`;
    const keyHit = findHostIdentity(dotted, void 0, knownHostIds);
    if (keyHit) {
      out.push(keyHit);
      continue;
    }
    out.push(...scanHostIdentity(v, knownHostIds, dotted));
  }
  return out;
}
function identityMessage(hit, where) {
  const what = hit.kind === "model-inventory" ? `'${hit.key}' persists per-host model inventory` : hit.kind === "host-family" ? `'${hit.key}' carries the host family '${hit.token}'` : hit.kind === "host-id" ? `'${hit.key}' carries the host id '${hit.token}'` : `'${hit.key}' carries the concrete model name '${hit.token}'`;
  return `${where}: ${what}. Durable config is policy only (KTD22) \u2014 host and models are bound per session on the run record (guild.session_binding.v1). Run \`guild config models\` to inspect this session's binding.`;
}
function assertPolicyWrite(key, value, opts = {}) {
  const where = opts.where ?? "config set";
  const hit = findHostIdentity(key, value, opts.knownHostIds ?? []);
  if (hit) throw new PolicyRejectedError(hit.kind, key, identityMessage(hit, where));
  const canonical = canonicalPolicyKey(key);
  const spec = BY_KEY2.get(canonical);
  if (!spec) {
    throw new PolicyRejectedError(
      "not-policy",
      key,
      `${where}: '${key}' is not a policy key. Durable config holds the closed policy set only (KTD22): ${POLICY_KEYS.map((s) => s.key).join(", ")}.`
    );
  }
  const valueErr = validatePolicyValue(spec, value);
  if (valueErr) throw new PolicyRejectedError("not-policy", key, `${where}: ${valueErr}`);
  return canonical;
}
function validatePolicyValue(spec, value) {
  if (value === null) {
    return spec.default === null ? null : `'${spec.key}' does not accept null`;
  }
  switch (spec.type) {
    case "enum":
      return typeof value === "string" && spec.values.includes(value) ? null : `'${spec.key}' must be one of: ${spec.values.join(" | ")}`;
    case "boolean":
      return typeof value === "boolean" ? null : `'${spec.key}' must be true or false`;
    case "integer":
      if (typeof value !== "number" || !Number.isInteger(value)) {
        return `'${spec.key}' must be an integer`;
      }
      break;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return `'${spec.key}' must be a number`;
      }
      break;
  }
  const n = value;
  if (spec.min !== void 0 && n < spec.min) return `'${spec.key}' must be >= ${spec.min}`;
  if (spec.max !== void 0 && n > spec.max) return `'${spec.key}' must be <= ${spec.max}`;
  return null;
}
function setByPath2(obj, dotted, value) {
  const parts = dotted.split(".");
  let cur = obj;
  for (const p of parts.slice(0, -1)) {
    const next = cur[p];
    if (next === void 0 || next === null || typeof next !== "object" || Array.isArray(next)) {
      cur[p] = {};
    }
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}
function getByPath2(obj, dotted) {
  let cur = obj;
  for (const p of dotted.split(".")) {
    if (cur === null || typeof cur !== "object") return void 0;
    cur = cur[p];
  }
  return cur;
}
var POLICY_KEYS, BY_KEY2, POLICY_KEY_ALIASES, HOST_FAMILY_TOKENS, MODEL_FAMILY_TOKENS, MODEL_NAME_PATTERNS, INVENTORY_KEY_PATTERNS, PolicyRejectedError;
var init_policy_keys = __esm({
  "src/domains/config/policy-keys.ts"() {
    init_kernel();
    POLICY_KEYS = deepFreeze([
      // Tier SELECTORS — which tier a lane starts at, never which model serves it.
      {
        key: "tiers.default",
        type: "enum",
        values: ["cheap", "mid", "powerful"],
        default: "mid",
        note: "tier a lane starts at when its score names none; the adapter maps tier\u2192model at dispatch"
      },
      // Score floors — the complexity score at which a lane is promoted a tier.
      {
        key: "tiers.floors.mid",
        type: "number",
        min: 0,
        max: 10,
        default: 3,
        note: "complexity-score floor at which a lane resolves to the mid tier"
      },
      {
        key: "tiers.floors.powerful",
        type: "number",
        min: 0,
        max: 10,
        default: 6,
        note: "complexity-score floor at which a lane resolves to the powerful tier"
      },
      {
        key: "advisorRounds",
        type: "integer",
        min: 0,
        max: 10,
        default: 2,
        note: "advisor escalation rounds a cell may spend before it blocks with next_need: budget (R72)"
      },
      {
        key: "budget.tokens",
        type: "integer",
        min: 0,
        default: null,
        note: "optional per-run token cap; null = uncapped. D-PROBE and inner verify do not decrement it"
      },
      {
        key: "budget.usd",
        type: "number",
        min: 0,
        default: null,
        note: "optional per-run spend cap in USD; null = uncapped"
      },
      {
        key: "team.compose_scope",
        type: "enum",
        values: ["phase", "goal"],
        default: "phase",
        note: "whether team-compose mints per phase or slices a roster per goal (KTD62)"
      },
      {
        key: "recall.backend",
        type: "enum",
        values: ["bm25", "hybrid"],
        default: "bm25",
        note: "recall backend; embeddings are cache only and a missing model fails open to bm25 (KTD67)"
      },
      {
        key: "recall.thresholds.min_score",
        type: "number",
        min: 0,
        max: 1,
        default: 0.2,
        note: "minimum BM25 score a recall hit needs to enter a bundle"
      },
      {
        key: "recall.thresholds.max_hits",
        type: "integer",
        min: 1,
        max: 100,
        default: 8,
        note: "maximum recall hits a lane bundle may carry"
      },
      {
        key: "review.critic",
        type: "enum",
        values: ["off", "advisor"],
        default: "advisor",
        note: "who plays critic; `advisor` is the machinery agent, never a new model family (KTD68)"
      },
      {
        key: "review.independence",
        type: "boolean",
        default: true,
        note: "a Team Lead may not review its own cell (KTD58); false only for single-agent local runs"
      },
      {
        key: "wiki.autopromote",
        type: "boolean",
        default: true,
        note: "harvest auto-promotes decisions on this cwd; false = candidates-only (KTD35)"
      },
      {
        key: "capabilities.projection",
        type: "boolean",
        default: false,
        note: "project this root's specialists, skills and mcp tools into the host's own folders at SessionStart (opt-in; layout 3)"
      },
      {
        key: "agent_mode",
        type: "enum",
        values: ["auto", "team", "agent", "subagent"],
        default: "auto",
        note: "dispatch backend PREFERENCE only; never a statement about which host is running"
      },
      {
        key: "dispatch.max_instances",
        type: "integer",
        min: 1,
        max: 32,
        default: 4,
        note: "live worker instances one run may hold at once; CONCURRENCY, not a roster cap (R46/KTD30)"
      }
    ]);
    BY_KEY2 = new Map(POLICY_KEYS.map((s) => [s.key, s]));
    POLICY_KEY_ALIASES = Object.freeze({
      "defaults.wiki.autopromote": "wiki.autopromote",
      "defaults.agent_mode": "agent_mode",
      "defaults.team.compose_scope": "team.compose_scope",
      "defaults.recall.backend": "recall.backend",
      "defaults.review.critic": "review.critic",
      "defaults.advisorRounds": "advisorRounds"
    });
    HOST_FAMILY_TOKENS = Object.freeze([
      "claude",
      "codex",
      "cursor",
      "gemini",
      "copilot",
      "windsurf",
      "aider",
      "antigravity",
      "pi",
      "cline",
      "continue",
      "zed"
    ]);
    MODEL_FAMILY_TOKENS = Object.freeze([
      "anthropic",
      "openai",
      "google"
    ]);
    MODEL_NAME_PATTERNS = Object.freeze([
      /\bopus\b/i,
      /\bsonnet\b/i,
      /\bhaiku\b/i,
      /\bfable\b/i,
      /\bgpt-?[0-9]/i,
      /\bo[1-9](?:-(?:mini|pro|preview))?\b/i,
      /\bgemini-[0-9]/i,
      /\bclaude-[a-z0-9]/i,
      /\bllama-?[0-9]/i,
      /\bmistral\b/i,
      /\bgrok-?[0-9]/i,
      /\bdeepseek\b/i,
      /\bqwen\b/i
    ]);
    INVENTORY_KEY_PATTERNS = Object.freeze([
      /^models(\.|$)/,
      /^defaults\.models(\.|$)/,
      /^host_profiles(\.|$)/,
      /^defaults\.host_profiles(\.|$)/,
      /^host(\.|$)/,
      /^defaults\.host(\.|$)/,
      /^roles\.[^.]+\.host(\.|$)/,
      /^defaults\.cross_host(\.|$)/
    ]);
    PolicyRejectedError = class extends Error {
      constructor(reason, key, message) {
        super(message);
        this.reason = reason;
        this.key = key;
        this.name = "PolicyRejectedError";
      }
      reason;
      key;
    };
  }
});

// src/domains/config/policy-resolver.ts
function hasDanglingLink(file) {
  let p = path23.resolve(file);
  for (; ; ) {
    let isLink = false;
    try {
      isLink = fs17.lstatSync(p).isSymbolicLink();
    } catch {
    }
    if (isLink && !fs17.existsSync(p)) return true;
    const parent = path23.dirname(p);
    if (parent === p) return false;
    p = parent;
  }
}
function readJsonFile(file) {
  let raw;
  try {
    raw = fs17.readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT" && !hasDanglingLink(file)) return null;
    throw new PolicyRejectedError("not-policy", file, `policy config: ${file} is unreadable (${e.message}).`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new PolicyRejectedError(
      "not-policy",
      file,
      `policy config: ${file} is not valid JSON (${e.message}). Refusing to resolve policy from a file Guild cannot parse.`
    );
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new PolicyRejectedError("not-policy", file, `policy config: ${file} must be a JSON object`);
  }
  return parsed;
}
function readLayer(file, layer, knownHostIds) {
  const parsed = readJsonFile(file);
  if (parsed === null) return null;
  const identity = scanHostIdentity(parsed, knownHostIds);
  if (identity.length > 0) {
    const hit = identity[0];
    throw new PolicyRejectedError(
      hit.kind,
      hit.key,
      `policy config (${layer}, ${file}): key '${hit.key}' carries ${hit.kind === "model-inventory" ? "per-host model inventory" : `'${hit.token}'`}. Durable config is policy only (KTD22); host and model are bound per session on the run record. Remove the key, or inspect the session with \`guild config models\`.`
    );
  }
  const out = /* @__PURE__ */ new Map();
  const aliases = [];
  for (const spec of POLICY_KEYS) {
    const canonical = getByPath2(parsed, spec.key);
    if (canonical !== void 0) {
      const err = validatePolicyValue(spec, canonical);
      if (err) {
        throw new PolicyRejectedError("not-policy", spec.key, `policy config (${layer}, ${file}): ${err}`);
      }
      out.set(spec.key, canonical);
    }
    for (const legacy of aliasesFor(spec.key)) {
      const v = getByPath2(parsed, legacy);
      if (v === void 0) continue;
      const err = validatePolicyValue(spec, v);
      if (err) {
        throw new PolicyRejectedError("not-policy", spec.key, `policy config (${layer}, ${file}): ${err}`);
      }
      const shadowed = out.has(spec.key);
      if (!shadowed) out.set(spec.key, v);
      aliases.push({ key: spec.key, legacy, layer, file, shadowed });
    }
  }
  const known = /* @__PURE__ */ new Set();
  for (const spec of POLICY_KEYS) {
    known.add(spec.key);
    for (const a of aliasesFor(spec.key)) known.add(a);
  }
  for (const dotted of leafPaths(parsed)) {
    if (known.has(dotted)) continue;
    if ([...known].some((k) => k.startsWith(`${dotted}.`))) {
      const v = getByPath2(parsed, dotted);
      if (v !== null && typeof v === "object" && !Array.isArray(v)) continue;
      throw new PolicyRejectedError(
        "not-policy",
        dotted,
        `policy config (${layer}, ${file}): '${dotted}' must be an object of policy keys.`
      );
    }
    throw new PolicyRejectedError(
      "not-policy",
      dotted,
      `policy config (${layer}, ${file}): '${dotted}' is not a policy key. The closed set is: ${POLICY_KEYS.map((s) => s.key).join(", ")}.`
    );
  }
  return { values: out, aliases };
}
function aliasesFor(canonical) {
  return ALIASES_BY_CANONICAL.get(canonical) ?? [];
}
function leafPaths(obj, prefix = "", out = []) {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    if (prefix !== "") out.push(prefix);
    return out;
  }
  const entries = Object.entries(obj);
  if (entries.length === 0 && prefix !== "") out.push(prefix);
  for (const [k, v] of entries) {
    if (k === "" || k.includes(".")) {
      throw new PolicyRejectedError("not-policy", k, `policy config: key '${k}' is empty or contains a '.'; use nested non-empty keys.`);
    }
    leafPaths(v, prefix === "" ? k : `${prefix}.${k}`, out);
  }
  return out;
}
function policyFilesFor(root, scope) {
  const storage = createGuildStorage(root, {
    profile: scope === "workspace" ? "workspace-only" : "standalone"
  });
  const scoped = scope === "workspace" ? storage.workspace : storage.project;
  if (!scoped) return null;
  const config = scoped.config();
  return { config, local: config.replace(/\.json$/, ".local.json") };
}
function policyOverlayFile(cwd) {
  try {
    return createGuildStorage(cwd).runtime(POLICY_OVERLAY_FILE);
  } catch {
    return null;
  }
}
function resolvePolicy(opts) {
  const knownHostIds = opts.knownHostIds ?? [];
  const policy = policyDefaults();
  const sources = {};
  for (const spec of POLICY_KEYS) sources[spec.key] = "builtin";
  const files = [];
  const legacyAliases = [];
  const layers = [];
  if (opts.workspaceRoot) {
    const ws = policyFilesFor(opts.workspaceRoot, "workspace");
    if (ws) {
      layers.push({ layer: "workspace", file: ws.config });
      layers.push({ layer: "workspace-local", file: ws.local });
    }
  }
  const project = policyFilesFor(opts.cwd, "project");
  if (project) {
    layers.push({ layer: "project", file: project.config });
    layers.push({ layer: "project-local", file: project.local });
  }
  const overlay = opts.overlayFile === void 0 ? policyOverlayFile(opts.cwd) : opts.overlayFile;
  if (overlay) layers.push({ layer: "overlay", file: overlay });
  for (const { layer, file } of layers) {
    const sparse = readLayer(file, layer, knownHostIds);
    if (sparse === null) continue;
    files.push({ layer, file });
    legacyAliases.push(...sparse.aliases);
    for (const [key, value] of sparse.values) {
      setByPath2(policy, key, value);
      sources[key] = layer;
    }
  }
  for (const [key, value] of Object.entries(opts.rigor ?? {})) {
    const spec = policyKeySpec(key);
    if (!spec) continue;
    setByPath2(policy, spec.key, value);
    sources[spec.key] = "rigor";
  }
  for (const [key, value] of Object.entries(opts.flags ?? {})) {
    if (value === void 0) continue;
    const canonical = canonicalPolicyKey(key);
    const spec = policyKeySpec(canonical);
    if (!spec) continue;
    const err = validatePolicyValue(spec, value);
    if (err) throw new PolicyRejectedError("not-policy", canonical, `policy config (cli): ${err}`);
    setByPath2(policy, spec.key, value);
    sources[spec.key] = "cli";
  }
  return { policy, sources, files, legacyAliases };
}
function policyValue(resolved, dotted) {
  return getByPath2(resolved.policy, canonicalPolicyKey(dotted));
}
var fs17, path23, POLICY_FILES, POLICY_OVERLAY_FILE, ALIASES_BY_CANONICAL;
var init_policy_resolver = __esm({
  "src/domains/config/policy-resolver.ts"() {
    fs17 = __toESM(require("node:fs"));
    path23 = __toESM(require("node:path"));
    init_policy_keys();
    init_state();
    POLICY_FILES = Object.freeze({
      project: "config/project.json",
      projectLocal: "config/project.local.json",
      workspace: "config/workspace.json",
      workspaceLocal: "config/workspace.local.json"
    });
    POLICY_OVERLAY_FILE = "policy-overlay.json";
    ALIASES_BY_CANONICAL = (() => {
      const m = /* @__PURE__ */ new Map();
      for (const [legacy, target] of Object.entries(POLICY_KEY_ALIASES)) {
        m.set(target, [...m.get(target) ?? [], legacy]);
      }
      return m;
    })();
  }
});

// src/domains/config/session-binding.ts
var HOST_TO_MODEL_FAMILY, ENV_SIGNALS, KNOWN_FAMILIES2, SESSION_BINDING_V1_FIELDS;
var init_session_binding = __esm({
  "src/domains/config/session-binding.ts"() {
    init_kernel();
    HOST_TO_MODEL_FAMILY = Object.freeze({
      claude: "anthropic",
      codex: "openai",
      copilot: "openai",
      cursor: "openai",
      gemini: "google",
      antigravity: "google"
    });
    ENV_SIGNALS = Object.freeze([
      { env: "GUILD_HOST_FAMILY", fromValue: true },
      { env: "CLAUDE_PLUGIN_ROOT", family: "claude" },
      { env: "CLAUDECODE", family: "claude" },
      { env: "CODEX_HOME", family: "codex" },
      { env: "CODEX_SANDBOX", family: "codex" },
      { env: "CURSOR_TRACE_ID", family: "cursor" },
      { env: "GEMINI_CLI", family: "gemini" }
    ]);
    KNOWN_FAMILIES2 = /* @__PURE__ */ new Set([...Object.keys(HOST_TO_MODEL_FAMILY), "cline", "zed", "aider", "windsurf", "pi"]);
    SESSION_BINDING_V1_FIELDS = Object.freeze([
      "schema_version",
      "run_id",
      "host_family",
      "surface",
      "detected_at",
      "models",
      "model_family",
      "prompt_compose",
      "evidence"
    ]);
  }
});

// src/domains/config/config-validation.ts
var init_config_validation = __esm({
  "src/domains/config/config-validation.ts"() {
    init_host_id_namespace();
  }
});

// src/domains/config/model-policy.ts
function isReviewClassPurpose(p) {
  return REVIEW_CLASS_PURPOSES.includes(p);
}
function parseSelector(raw) {
  if (typeof raw !== "string" || raw.length === 0) {
    throw new Error(`selector_malformed: empty or non-string selector`);
  }
  if (raw.startsWith("id:")) {
    const id = raw.slice(3);
    if (!id) throw new Error(`selector_malformed: "id:" needs a canonical_id (got "${raw}")`);
    return { form: "id", canonical_id: id };
  }
  if (raw.startsWith("alias:")) {
    const alias = raw.slice(6);
    if (!alias) throw new Error(`selector_malformed: "alias:" needs an alias (got "${raw}")`);
    return { form: "alias", alias };
  }
  if (raw.startsWith("expr:")) {
    const body = raw.slice(5);
    if (!body) throw new Error(`selector_malformed: "expr:" needs conjuncts (got "${raw}")`);
    const out = {};
    for (const conjunct of body.split(";")) {
      const eq = conjunct.indexOf("=");
      if (eq <= 0) throw new Error(`selector_malformed: bad conjunct "${conjunct}" in "${raw}"`);
      const key = conjunct.slice(0, eq);
      const value = conjunct.slice(eq + 1);
      if (key === "model_family") {
        if (out.model_family !== void 0)
          throw new Error(`selector_malformed: duplicate conjunct key "model_family" in "${raw}"`);
        if (!value) throw new Error(`selector_malformed: empty model_family in "${raw}"`);
        out.model_family = value;
      } else if (key === "tier") {
        if (out.tier !== void 0)
          throw new Error(`selector_malformed: duplicate conjunct key "tier" in "${raw}"`);
        if (!POLICY_TIERS.includes(value)) {
          throw new Error(
            `selector_malformed: tier "${value}" invalid in "${raw}" (cheap|mid|powerful; tier=unknown is invalid)`
          );
        }
        out.tier = value;
      } else {
        throw new Error(`selector_malformed: unknown expr key "${key}" in "${raw}" (closed: model_family, tier)`);
      }
    }
    if (out.model_family === void 0 && out.tier === void 0) {
      throw new Error(`selector_malformed: expr needs at least one conjunct ("${raw}")`);
    }
    return { form: "expr", ...out };
  }
  throw new Error(
    `selector_malformed: "${raw}" is not id:/alias:/expr: (bare strings and unknown prefixes are rejected)`
  );
}
function maxComplexity(a, b) {
  return COMPLEXITY_ORDER[a] >= COMPLEXITY_ORDER[b] ? a : b;
}
function purposeComplexityFloor(purpose) {
  return purpose === "research" ? "hard" : "easy";
}
function purposeTierFloor(purpose) {
  if (purpose === "research" || isReviewClassPurpose(purpose)) return "powerful";
  return null;
}
function reachableComplexities(purpose, minEffectiveComplexity) {
  const floor = maxComplexity(purposeComplexityFloor(purpose), minEffectiveComplexity);
  return COMPLEXITIES.filter((c) => COMPLEXITY_ORDER[c] >= COMPLEXITY_ORDER[floor]);
}
function isPlainObject3(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function rejectUnknownKeys(obj, allowed, where, rejects) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) {
      rejects.push(`${where}: unknown key "${k}" (closed key set: ${allowed.join(", ")})`);
    }
  }
}
function validateSelectorEntry(entry, where, rejects) {
  if (!isPlainObject3(entry)) {
    rejects.push(`${where}: selector entry must be an object with a "selector" key`);
    return;
  }
  rejectUnknownKeys(entry, ["selector", "effort", "capabilities"], where, rejects);
  if (typeof entry["selector"] !== "string") {
    rejects.push(`${where}: "selector" must be a string (bare/missing selectors are rejected)`);
  } else {
    try {
      parseSelector(entry["selector"]);
    } catch (e) {
      rejects.push(`${where}: ${e.message}`);
    }
  }
  if (entry["effort"] !== void 0 && entry["effort"] !== null && typeof entry["effort"] !== "string") {
    rejects.push(`${where}: "effort" must be a string or null`);
  }
  if (entry["capabilities"] !== void 0) {
    const caps = entry["capabilities"];
    if (!Array.isArray(caps) || caps.some((c) => typeof c !== "string")) {
      rejects.push(`${where}: "capabilities" must be an array of capability-key strings`);
    }
  }
}
function validateModelPolicy(input, opts) {
  const rejects = [];
  if (!isPlainObject3(input)) {
    return [`model_policy: must be an object (guild.model_policy.v2)`];
  }
  rejectUnknownKeys(input, ["version", "allow_advertised_attempt", "purposes"], "model_policy", rejects);
  if (input["version"] !== 2) {
    rejects.push(`model_policy.version: must be 2 (got ${JSON.stringify(input["version"])})`);
  }
  if (input["allow_advertised_attempt"] !== void 0 && typeof input["allow_advertised_attempt"] !== "boolean") {
    rejects.push(`model_policy.allow_advertised_attempt: must be a boolean (default false)`);
  }
  const purposes = input["purposes"];
  if (!isPlainObject3(purposes)) {
    rejects.push(`model_policy.purposes: must be an object keyed by the closed purpose enum`);
    return rejects;
  }
  for (const [purposeKey, rawPurpose] of Object.entries(purposes)) {
    const where = `model_policy.purposes.${purposeKey}`;
    if (!POLICY_PURPOSES.includes(purposeKey)) {
      rejects.push(`${where}: unknown purpose (closed enum: ${POLICY_PURPOSES.join(", ")})`);
      continue;
    }
    const purpose = purposeKey;
    if (!isPlainObject3(rawPurpose)) {
      rejects.push(`${where}: must be an object`);
      continue;
    }
    rejectUnknownKeys(
      rawPurpose,
      ["min_effective_complexity", "independence", "confirm_on_degradation", "routes"],
      where,
      rejects
    );
    const minC = rawPurpose["min_effective_complexity"];
    if (!COMPLEXITIES.includes(minC)) {
      rejects.push(`${where}.min_effective_complexity: must be easy|medium|hard`);
    }
    if (purpose === "research" && minC !== "hard") {
      rejects.push(
        `${where}.min_effective_complexity: research is ALWAYS hard/powerful (research_always_hard); "${String(minC)}" lowers the non-downgradable floor`
      );
    }
    const independence = rawPurpose["independence"];
    if (!INDEPENDENCE_LEVELS.includes(independence)) {
      rejects.push(`${where}.independence: must be none|prefer_cross_family|require_cross_family`);
    }
    if (typeof rawPurpose["confirm_on_degradation"] !== "boolean") {
      rejects.push(`${where}.confirm_on_degradation: must be a boolean`);
    }
    if (independence === "require_cross_family" && rawPurpose["confirm_on_degradation"] === false) {
      rejects.push(
        `${where}: independence require_cross_family requires confirm_on_degradation:true (a same-family fallback must take the explicit weak-degradation labelling path, never silent)`
      );
    }
    const routes = rawPurpose["routes"];
    if (!Array.isArray(routes) || routes.length === 0) {
      rejects.push(`${where}.routes: must be a non-empty array (closed route table, \xA71b)`);
      continue;
    }
    routes.forEach((rawRoute, i) => {
      const rWhere = `${where}.routes[${i}]`;
      if (!isPlainObject3(rawRoute)) {
        rejects.push(`${rWhere}: must be an object`);
        return;
      }
      rejectUnknownKeys(
        rawRoute,
        ["complexity", "condition", "preferred", "fallbacks", "provider_default"],
        rWhere,
        rejects
      );
      const complexity = rawRoute["complexity"];
      if (complexity !== "any" && !COMPLEXITIES.includes(complexity)) {
        rejects.push(`${rWhere}.complexity: must be easy|medium|hard|any`);
      }
      const condition = rawRoute["condition"];
      if (condition !== void 0) {
        if (!isPlainObject3(condition)) {
          rejects.push(`${rWhere}.condition: must be an object {kind, model_family}`);
        } else {
          rejectUnknownKeys(condition, ["kind", "model_family"], `${rWhere}.condition`, rejects);
          const kind = condition["kind"];
          if (!CONDITION_KINDS.includes(kind)) {
            rejects.push(`${rWhere}.condition.kind: must be always|producer_model_family_is|producer_model_family_is_not`);
          } else if (kind === "always") {
            if (condition["model_family"] !== null && condition["model_family"] !== void 0) {
              rejects.push(`${rWhere}.condition.model_family: MUST be null when kind = always`);
            }
          } else {
            if (typeof condition["model_family"] !== "string" || condition["model_family"].length === 0) {
              rejects.push(`${rWhere}.condition.model_family: REQUIRED (non-empty string) when kind \u2260 always`);
            }
            if (!isReviewClassPurpose(purpose)) {
              rejects.push(
                `${rWhere}.condition: non-always conditions are valid ONLY on review-class purposes (advisory, adversarial, security, adversarial-security) \u2014 "${purpose}" has no producer`
              );
            }
          }
        }
      }
      const preferred = rawRoute["preferred"];
      if (!Array.isArray(preferred) || preferred.length === 0) {
        rejects.push(`${rWhere}.preferred: must be a non-empty ordered selector list`);
      } else {
        preferred.forEach((entry, j) => validateSelectorEntry(entry, `${rWhere}.preferred[${j}]`, rejects));
        if (purpose === "security") {
          preferred.forEach((entry, j) => {
            if (isPlainObject3(entry) && typeof entry["selector"] === "string" && !entry["selector"].startsWith("id:")) {
              rejects.push(
                `${rWhere}.preferred[${j}]: security-purpose preferred selectors must be pinned "id:" selectors (got "${entry["selector"]}")`
              );
            }
          });
        }
      }
      const fallbacks = rawRoute["fallbacks"];
      if (!Array.isArray(fallbacks)) {
        rejects.push(`${rWhere}.fallbacks: must be an array (may be empty)`);
      } else {
        fallbacks.forEach((entry, j) => validateSelectorEntry(entry, `${rWhere}.fallbacks[${j}]`, rejects));
      }
      const tierFloor = purposeTierFloor(purpose);
      if (tierFloor !== null) {
        const checkSelectorFloor = (entry, sWhere) => {
          if (!isPlainObject3(entry) || typeof entry["selector"] !== "string") return;
          let parsed;
          try {
            parsed = parseSelector(entry["selector"]);
          } catch {
            return;
          }
          if (parsed.form === "expr" && parsed.tier !== void 0 && parsed.tier !== tierFloor) {
            rejects.push(
              `${sWhere}: "${entry["selector"]}" names tier "${parsed.tier}" on a "${purpose}" route \u2014 the \xA73 purpose tier floor is "${tierFloor}" (non-downgradable)`
            );
            return;
          }
          const catalog = opts?.catalog_models;
          if (!catalog) return;
          for (const m of catalog) {
            const matches = parsed.form === "id" ? m.canonical_id === parsed.canonical_id : parsed.form === "alias" ? Array.isArray(m.aliases) && m.aliases.includes(parsed.alias) : (parsed.model_family === void 0 || m.model_family === parsed.model_family) && (parsed.tier === void 0 || m.tier === parsed.tier);
            if (matches && m.tier !== tierFloor) {
              rejects.push(
                `${sWhere}: "${entry["selector"]}" resolves to catalog model "${String(m.canonical_id)}" at tier "${m.tier ?? "unknown"}" \u2014 "${purpose}" routes must stay at the "${tierFloor}" floor (\xA73; research_always_hard forces hard AND powerful)`
              );
            }
          }
        };
        if (Array.isArray(preferred)) {
          preferred.forEach((entry, j) => checkSelectorFloor(entry, `${rWhere}.preferred[${j}]`));
        }
        if (Array.isArray(fallbacks)) {
          fallbacks.forEach((entry, j) => checkSelectorFloor(entry, `${rWhere}.fallbacks[${j}]`));
        }
      }
      const providerDefault = rawRoute["provider_default"];
      if (providerDefault !== void 0 && providerDefault !== "forbid" && providerDefault !== "allow_last_resort") {
        rejects.push(`${rWhere}.provider_default: must be forbid|allow_last_resort (default forbid)`);
      }
      if (providerDefault === "allow_last_resort" && (purpose === "research" || isReviewClassPurpose(purpose))) {
        rejects.push(
          `${rWhere}.provider_default: allow_last_resort is rejected on "${purpose}" routes (research and review-class purposes must be forbid)`
        );
      }
    });
    if (COMPLEXITIES.includes(minC)) {
      const reachable = reachableComplexities(purpose, minC);
      for (const c of reachable) {
        const covered = routes.some((r) => {
          if (!isPlainObject3(r)) return false;
          const rc = r["complexity"];
          const cond = r["condition"];
          const isAlways = cond === void 0 || isPlainObject3(cond) && cond["kind"] === "always";
          return (rc === c || rc === "any") && isAlways;
        });
        if (!covered) {
          rejects.push(
            `${where}.routes: route_incomplete \u2014 reachable effective_complexity "${c}" has no matching always-condition row (\xA71b coverage)`
          );
        }
      }
    }
  }
  return rejects;
}
var POLICY_PURPOSES, REVIEW_CLASS_PURPOSES, COMPLEXITIES, CONDITION_KINDS, INDEPENDENCE_LEVELS, POLICY_TIERS, COMPLEXITY_ORDER, OPERATOR_BASELINE_POLICY;
var init_model_policy = __esm({
  "src/domains/config/model-policy.ts"() {
    init_kernel();
    POLICY_PURPOSES = Object.freeze([
      "general",
      "implementation",
      "planning",
      "research",
      "advisory",
      "adversarial",
      "security",
      "adversarial-security"
    ]);
    REVIEW_CLASS_PURPOSES = Object.freeze([
      "advisory",
      "adversarial",
      "security",
      "adversarial-security"
    ]);
    COMPLEXITIES = Object.freeze(["easy", "medium", "hard"]);
    CONDITION_KINDS = Object.freeze([
      "always",
      "producer_model_family_is",
      "producer_model_family_is_not"
    ]);
    INDEPENDENCE_LEVELS = Object.freeze(["none", "prefer_cross_family", "require_cross_family"]);
    POLICY_TIERS = Object.freeze(["cheap", "mid", "powerful"]);
    COMPLEXITY_ORDER = { easy: 0, medium: 1, hard: 2 };
    OPERATOR_BASELINE_POLICY = deepFreeze({
      version: 2,
      allow_advertised_attempt: false,
      purposes: {
        general: {
          min_effective_complexity: "easy",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "easy",
              preferred: [{ selector: "alias:haiku", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=cheap" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "medium",
              preferred: [{ selector: "alias:sonnet", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=mid" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "hard",
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "allow_last_resort"
            }
          ]
        },
        implementation: {
          min_effective_complexity: "easy",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "easy",
              preferred: [{ selector: "alias:haiku", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=cheap" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "medium",
              preferred: [{ selector: "alias:sonnet", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=mid" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "hard",
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "allow_last_resort"
            }
          ]
        },
        planning: {
          min_effective_complexity: "easy",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "easy",
              preferred: [{ selector: "alias:haiku", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=cheap" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "medium",
              preferred: [{ selector: "alias:sonnet", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:tier=mid" }],
              provider_default: "allow_last_resort"
            },
            {
              complexity: "hard",
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "allow_last_resort"
            }
          ]
        },
        research: {
          // Redundant with the §3 forced floor; stated for closure.
          min_effective_complexity: "hard",
          independence: "none",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "hard",
              // the ONLY reachable value (research_always_hard, §3)
              preferred: [{ selector: "id:claude-fable-5", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }, { selector: "expr:tier=powerful" }],
              provider_default: "forbid"
            }
          ]
        },
        advisory: {
          min_effective_complexity: "easy",
          independence: "prefer_cross_family",
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "any",
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "expr:model_family=gpt;tier=powerful" }],
              provider_default: "forbid"
            }
          ]
        },
        adversarial: {
          min_effective_complexity: "easy",
          // Same-family fallback allowed but ALWAYS weak-labelled (resolution §7a).
          independence: "prefer_cross_family",
          confirm_on_degradation: true,
          routes: [
            {
              // Producer is not gpt-family → gpt reviewer is cross-family.
              complexity: "any",
              condition: { kind: "producer_model_family_is_not", model_family: "gpt" },
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              // may be same-family as producer ⇒ weak, labelled
              provider_default: "forbid"
            },
            {
              // Producer IS gpt-family → claude reviewer restores independence.
              complexity: "any",
              condition: { kind: "producer_model_family_is", model_family: "gpt" },
              preferred: [{ selector: "id:claude-opus-4-8", effort: null, capabilities: [] }],
              fallbacks: [{ selector: "expr:model_family=claude;tier=powerful" }],
              provider_default: "forbid"
            },
            {
              // Producer family unknown → weak either way (resolution §7a); review still runs.
              complexity: "any",
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              provider_default: "forbid"
            }
          ]
        },
        security: {
          min_effective_complexity: "easy",
          independence: "none",
          // same-family claude is deliberate (pinned-model rationale)
          confirm_on_degradation: true,
          routes: [
            {
              complexity: "any",
              preferred: [{ selector: "id:claude-opus-4-8", effort: null, capabilities: [] }],
              // pinned id REQUIRED (§5)
              fallbacks: [{ selector: "expr:model_family=claude;tier=powerful" }],
              provider_default: "forbid"
            }
          ]
        },
        "adversarial-security": {
          min_effective_complexity: "easy",
          independence: "require_cross_family",
          // adjudicated weak ⇒ NO strong sign-off (resolution §7a)
          confirm_on_degradation: true,
          routes: [
            {
              // Producer not gpt-family → gpt reviewer is cross-family.
              complexity: "any",
              condition: { kind: "producer_model_family_is_not", model_family: "gpt" },
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              // Cannot restore independence on this branch ⇒ weak ⇒ NO strong sign-off.
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              provider_default: "forbid"
            },
            {
              // Producer IS gpt-family → claude restores family independence.
              complexity: "any",
              condition: { kind: "producer_model_family_is", model_family: "gpt" },
              preferred: [{ selector: "id:claude-opus-4-8", effort: null, capabilities: [] }],
              fallbacks: [],
              // nothing further — beyond this there is NO strong sign-off
              provider_default: "forbid"
            },
            {
              // Producer family unknown → weak regardless; NO strong sign-off.
              complexity: "any",
              preferred: [{ selector: "id:gpt-5.6-sol", effort: "xhigh", capabilities: [] }],
              fallbacks: [{ selector: "id:claude-opus-4-8" }],
              provider_default: "forbid"
            }
          ]
        }
      }
    });
  }
});

// src/domains/config/workspace-manifest.ts
function parseWorkspaceManifest(manifestPath) {
  let raw;
  try {
    if (!fs18.existsSync(manifestPath)) return { status: "absent" };
    raw = fs18.readFileSync(manifestPath, "utf8");
  } catch (e) {
    return { status: "parse_error", error: e instanceof Error ? e.message : String(e) };
  }
  let manifest;
  try {
    manifest = JSON.parse(raw);
  } catch (e) {
    return { status: "parse_error", error: e instanceof Error ? e.message : String(e) };
  }
  if (manifest && manifest.is_workspace === true) {
    return { status: "workspace", manifest };
  }
  return { status: "not_workspace" };
}
function discoverWorkspace(startDir) {
  let current = path24.dirname(startDir);
  const fsRoot = path24.parse(current).root;
  while (current !== fsRoot) {
    const manifestPath = path24.join(durableGuildDir(current), "workspace.json");
    const parsed = parseWorkspaceManifest(manifestPath);
    if (parsed.status === "workspace") {
      return { rootDir: current, manifest: parsed.manifest };
    }
    if (parsed.status === "not_workspace") {
      return null;
    }
    const parent = path24.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}
var fs18, path24;
var init_workspace_manifest = __esm({
  "src/domains/config/workspace-manifest.ts"() {
    fs18 = __toESM(require("fs"));
    path24 = __toESM(require("path"));
    init_state();
  }
});

// src/domains/config/settings-reader.ts
function sparseRoles(raw) {
  const out = {};
  for (const k of ["host", "advisory", "adversarial"]) {
    const v = raw[k];
    if (v === null) out[k] = null;
    else if (typeof v === "string") {
      const normalized = normalizeHostId(v);
      if (normalized) out[k] = normalized;
    }
  }
  return out;
}
function sparseHostProfiles(raw) {
  return filterHostProfiles(raw);
}
function sparseTierHostMap(raw) {
  const out = {};
  for (const hk of Object.keys(raw)) {
    const canonicalHostId = normalizeHostId(hk);
    if (canonicalHostId) out[canonicalHostId] = raw[hk];
  }
  return out;
}
function normalizeDispatchHostId(value) {
  const normalized = normalizeHostId(value);
  return normalized && DISPATCH_HOST_IDS.has(normalized) ? normalized : null;
}
function coerceCapability(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw;
  if (CAPABILITY_RESOLVER_MODES.includes(r["resolver_mode"])) {
    out.resolver_mode = r["resolver_mode"];
  }
  if (CAPABILITY_AUTO_CREATE_POLICIES.includes(r["auto_create_policy"])) {
    out.auto_create_policy = r["auto_create_policy"];
  }
  const b = r["suggestion_budget"];
  if (typeof b === "number" && Number.isFinite(b)) {
    out.suggestion_budget = Math.min(
      CAPABILITY_SUGGESTION_BUDGET_MAX,
      Math.max(CAPABILITY_SUGGESTION_BUDGET_MIN, Math.trunc(b))
    );
  }
  const roles = r["starter_roles"];
  if (Array.isArray(roles)) {
    const seen = /* @__PURE__ */ new Set();
    const acc = [];
    for (const entry of roles) {
      if (!isCanonicalRoleSlug(entry)) continue;
      const key = roleSlugDedupKey(entry);
      if (seen.has(key)) continue;
      seen.add(key);
      acc.push(entry);
    }
    out.starter_roles = acc;
  }
  return out;
}
function isPlainObject4(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function deepMerge(base, overlay) {
  const result = Object.assign(/* @__PURE__ */ Object.create(null), base);
  for (const [k, v] of Object.entries(overlay)) {
    if (PROTO_POISON_KEYS.has(k)) continue;
    if (Array.isArray(v)) {
      result[k] = v;
    } else if (isPlainObject4(v) && isPlainObject4(result[k])) {
      result[k] = deepMerge(
        result[k],
        v
      );
    } else {
      result[k] = v;
    }
  }
  return { ...result };
}
function stampLayer(sources, obj, layer, prefix = "") {
  for (const [k, v] of Object.entries(obj)) {
    if (PROTO_POISON_KEYS.has(k) || v === void 0) continue;
    const full = prefix ? `${prefix}.${k}` : k;
    sources[full] = layer;
    if (isPlainObject4(v)) {
      stampLayer(sources, v, layer, full);
    } else {
      const below = `${full}.`;
      for (const s of Object.keys(sources)) if (s.startsWith(below)) delete sources[s];
    }
  }
}
function collectKeyPaths(obj, prefix = "") {
  const paths = /* @__PURE__ */ new Set();
  for (const [k, v] of Object.entries(obj)) {
    if (PROTO_POISON_KEYS.has(k)) continue;
    const full = prefix ? `${prefix}.${k}` : k;
    paths.add(full);
    if (isPlainObject4(v)) {
      for (const sub of collectKeyPaths(v, full)) {
        paths.add(sub);
      }
    }
  }
  return paths;
}
function validateLocalKeysOrThrow(localObj, baseObj) {
  const basePaths = collectKeyPaths(baseObj);
  for (const key of Object.keys(localObj)) {
    if (PROTO_POISON_KEYS.has(key)) {
      throw new Error(
        `share-dot-guild: settings.local.json key '${key}' is a dangerous prototype key \u2014 rejected.`
      );
    }
    if (key.startsWith("_")) continue;
    if (!basePaths.has(key)) {
      throw new Error(
        `share-dot-guild: settings.local.json key '${key}' not in settings.json schema \u2014 refusing to silently extend. Declare it in settings.json first (with the team default) or remove it from settings.local.json.`
      );
    }
  }
}
function rigorProfile(rigor) {
  switch (rigor) {
    case "quick":
      return { loops: "none", loop_cap: null, review: "off" };
    case "deep":
      return { loops: "all", loop_cap: 16, review: "cross" };
    case "standard":
    default:
      return { loops: "spec,plan", loop_cap: 16, review: "local" };
  }
}
function parseSettingsFile(filePath) {
  if (!fs19.existsSync(filePath)) return {};
  let parsed;
  try {
    parsed = JSON.parse(fs19.readFileSync(filePath, "utf8"));
  } catch {
    return {};
  }
  return parseSettingsFile_fromParsed(parsed);
}
function parseLocalFile(guildDir) {
  const localPath = path25.join(guildDir, "settings.local.json");
  if (!fs19.existsSync(localPath)) return {};
  let localParsed;
  try {
    localParsed = JSON.parse(fs19.readFileSync(localPath, "utf8"));
  } catch {
    return {};
  }
  validateLocalKeysOrThrow(localParsed, DEFAULTS2);
  return parseSettingsFile_fromParsed(localParsed);
}
function parseSettingsFile_fromParsed(parsed) {
  const out = {};
  if (VALID_RIGOR.has(parsed["rigor"]))
    out.rigor = parsed["rigor"];
  if (Array.isArray(parsed["auto_approve"]))
    out.auto_approve = parsed["auto_approve"];
  if (VALID_REVIEW.has(parsed["review"]))
    out.review = parsed["review"];
  if (parsed["host"] === "auto") out.host = "auto";
  else if (typeof parsed["host"] === "string") {
    const normalized = normalizeDispatchHostId(parsed["host"]);
    if (normalized) out.host = normalized;
  }
  if (parsed["host_mode"] === null) out.host_mode = null;
  else if (typeof parsed["host_mode"] === "string" && HOST_MODES.includes(parsed["host_mode"]))
    out.host_mode = parsed["host_mode"];
  if (isPlainObject4(parsed["roles"]))
    out.roles = sparseRoles(parsed["roles"]);
  if (isPlainObject4(parsed["host_profiles"]))
    out.host_profiles = sparseHostProfiles(parsed["host_profiles"]);
  if (parsed["initiative_default"] === null || typeof parsed["initiative_default"] === "string")
    out.initiative_default = parsed["initiative_default"];
  if (parsed["index"] === "auto" || parsed["index"] === "off")
    out.index = parsed["index"];
  if (typeof parsed["record_status_runs"] === "boolean")
    out.record_status_runs = parsed["record_status_runs"];
  if (parsed["codex_skip_enforcement"] === "warn" || parsed["codex_skip_enforcement"] === "block")
    out.codex_skip_enforcement = parsed["codex_skip_enforcement"];
  if (VALID_AGENT_MODE.has(parsed["agent_mode"]))
    out.agent_mode = parsed["agent_mode"];
  if (isPlainObject4(parsed["workspace"])) {
    const ws = parsed["workspace"];
    const wsMode = ws["mode"];
    if (wsMode === "auto" || wsMode === "on" || wsMode === "off") {
      out.workspace = { mode: wsMode };
    }
  }
  if (parsed["model_policy"] === null) out.model_policy = null;
  else if (isPlainObject4(parsed["model_policy"]) && validateModelPolicy(parsed["model_policy"]).length === 0)
    out.model_policy = parsed["model_policy"];
  if (isPlainObject4(parsed["models"])) {
    const rawModels = parsed["models"];
    const sparse = {};
    if (typeof rawModels["enabled"] === "boolean") sparse.enabled = rawModels["enabled"];
    if (isPlainObject4(rawModels["tiers"])) {
      const rt = rawModels["tiers"];
      const sparseTiers = {};
      for (const tier of ["cheap", "mid", "powerful"]) {
        if (isPlainObject4(rt[tier])) sparseTiers[tier] = sparseTierHostMap(rt[tier]);
      }
      sparse.tiers = sparseTiers;
    }
    if (isPlainObject4(rawModels["scoreWeights"])) sparse.scoreWeights = rawModels["scoreWeights"];
    if (isPlainObject4(rawModels["thresholds"])) sparse.thresholds = rawModels["thresholds"];
    if (typeof rawModels["advisorRounds"] === "number" && rawModels["advisorRounds"] >= 1)
      sparse.advisorRounds = Math.floor(rawModels["advisorRounds"]);
    if (Array.isArray(rawModels["escalationMarkers"])) sparse.escalationMarkers = rawModels["escalationMarkers"];
    if (typeof rawModels["recallBeforeRead"] === "boolean") sparse.recallBeforeRead = rawModels["recallBeforeRead"];
    if (typeof rawModels["recallScoreThreshold"] === "number") sparse.recallScoreThreshold = rawModels["recallScoreThreshold"];
    if (typeof rawModels["structuredOutputRequired"] === "boolean") sparse.structuredOutputRequired = rawModels["structuredOutputRequired"];
    if (isPlainObject4(rawModels["cacheTTL"])) {
      const rttl = rawModels["cacheTTL"];
      const newTTL = {};
      if (VALID_CACHE_TTL.has(rttl["coordinator"])) newTTL.coordinator = rttl["coordinator"];
      if (VALID_CACHE_TTL.has(rttl["leaf"])) newTTL.leaf = rttl["leaf"];
      sparse.cacheTTL = newTTL;
    }
    if (typeof rawModels["importanceGate"] === "number" && rawModels["importanceGate"] >= 1 && rawModels["importanceGate"] <= 5)
      sparse.importanceGate = Math.floor(rawModels["importanceGate"]);
    if (typeof rawModels["compositeRecall"] === "boolean")
      sparse.compositeRecall = rawModels["compositeRecall"];
    if (typeof rawModels["importanceAtIngest"] === "boolean")
      sparse.importanceAtIngest = rawModels["importanceAtIngest"];
    if (typeof rawModels["ingestSimilarityGate"] === "number" && rawModels["ingestSimilarityGate"] >= 0 && rawModels["ingestSimilarityGate"] <= 1)
      sparse.ingestSimilarityGate = rawModels["ingestSimilarityGate"];
    if (isPlainObject4(rawModels["shortOutputThreshold"])) {
      const sot = rawModels["shortOutputThreshold"];
      const sotMerged = {};
      for (const taskType of Object.keys(sot)) {
        if (!isPlainObject4(sot[taskType])) continue;
        const innerRaw = sot[taskType];
        const innerMerged = {};
        for (const tier of Object.keys(innerRaw)) {
          if (typeof innerRaw[tier] === "number") innerMerged[tier] = innerRaw[tier];
        }
        if (Object.keys(innerMerged).length > 0) sotMerged[taskType] = innerMerged;
      }
      sparse.shortOutputThreshold = sotMerged;
    }
    if (isPlainObject4(rawModels["knowledge"])) {
      const rawK = rawModels["knowledge"];
      const sparseK = {};
      if (typeof rawK["maxDepth"] === "number" && rawK["maxDepth"] >= 1)
        sparseK.maxDepth = Math.floor(rawK["maxDepth"]);
      if (typeof rawK["maxBranching"] === "number" && rawK["maxBranching"] >= 1)
        sparseK.maxBranching = Math.floor(rawK["maxBranching"]);
      if (typeof rawK["minTopicImportance"] === "number" && rawK["minTopicImportance"] >= 0 && rawK["minTopicImportance"] <= 1)
        sparseK.minTopicImportance = rawK["minTopicImportance"];
      if (typeof rawK["relMinConf"] === "number" && rawK["relMinConf"] >= 0 && rawK["relMinConf"] <= 1)
        sparseK.relMinConf = rawK["relMinConf"];
      if (typeof rawK["maxFiles"] === "number" && rawK["maxFiles"] >= 1)
        sparseK.maxFiles = Math.floor(rawK["maxFiles"]);
      if (typeof rawK["maxTokens"] === "number" && rawK["maxTokens"] >= 1)
        sparseK.maxTokens = Math.floor(rawK["maxTokens"]);
      if (typeof rawK["batchSize"] === "number" && rawK["batchSize"] >= 1)
        sparseK.batchSize = Math.floor(rawK["batchSize"]);
      sparse.knowledge = sparseK;
    }
    out.models = sparse;
  }
  if (isPlainObject4(parsed["security"])) {
    const rawSec = parsed["security"];
    const sparseSec = {};
    const bpp = rawSec["bypass_permissions_policy"];
    if (bpp === "deny" || bpp === "audit" || bpp === "allow") sparseSec.bypass_permissions_policy = bpp;
    out.security = sparseSec;
  }
  if (isPlainObject4(parsed["secrets_policy"])) {
    const rawSp = parsed["secrets_policy"];
    const sparseSp = {};
    if (Array.isArray(rawSp["env_allowlist"])) sparseSp.env_allowlist = rawSp["env_allowlist"];
    if (Array.isArray(rawSp["redaction_patterns"])) sparseSp.redaction_patterns = rawSp["redaction_patterns"];
    if (rawSp["fail_mode_durable"] === "closed" || rawSp["fail_mode_durable"] === "open") sparseSp.fail_mode_durable = rawSp["fail_mode_durable"];
    if (rawSp["fail_mode_telemetry"] === "open" || rawSp["fail_mode_telemetry"] === "closed") sparseSp.fail_mode_telemetry = rawSp["fail_mode_telemetry"];
    out.secrets_policy = sparseSp;
  }
  if (isPlainObject4(parsed["mcp"])) {
    const rawMcp = parsed["mcp"];
    const sparseMcp = {};
    if (isPlainObject4(rawMcp["tool_description_hashes"]))
      sparseMcp.tool_description_hashes = rawMcp["tool_description_hashes"];
    if (typeof rawMcp["stdio_available"] === "boolean") sparseMcp.stdio_available = rawMcp["stdio_available"];
    if (typeof rawMcp["http_available"] === "boolean") sparseMcp.http_available = rawMcp["http_available"];
    if (rawMcp["bridge_package"] === null || typeof rawMcp["bridge_package"] === "string")
      sparseMcp.bridge_package = rawMcp["bridge_package"];
    out.mcp = sparseMcp;
  }
  if (isPlainObject4(parsed["capability"])) {
    const rawCapability = parsed["capability"];
    const known = {};
    for (const k of Object.keys(rawCapability)) {
      if (VALID_CAPABILITY_KEYS.has(k)) known[k] = rawCapability[k];
    }
    out.capability = coerceCapability(known);
  }
  if (typeof parsed["statusline"] === "boolean") out.statusline = parsed["statusline"];
  if (typeof parsed["adversarial_review_provider"] === "string") {
    out.adversarial_review_provider = parsed["adversarial_review_provider"];
  }
  if (typeof parsed["loops"] === "string" || parsed["loops"] === null)
    out.loops = parsed["loops"];
  if (typeof parsed["loop_cap"] === "number")
    out.loop_cap = Math.min(256, Math.max(1, parsed["loop_cap"]));
  if (typeof parsed["codex_cap"] === "number")
    out.codex_cap = Math.min(10, Math.max(1, parsed["codex_cap"]));
  if (isPlainObject4(parsed["defaults"])) {
    const rawDefaults = parsed["defaults"];
    const sparseDefaults = {};
    for (const k of Object.keys(rawDefaults)) {
      if (DEFAULTS_ALLOWED_KEYS.has(k)) sparseDefaults[k] = rawDefaults[k];
    }
    out.defaults = sparseDefaults;
  }
  return out;
}
function assembleLayers(layers, flagsLayer) {
  let accumulated = deepMerge(/* @__PURE__ */ Object.create(null), DEFAULTS2);
  for (const layer of layers) {
    if (Object.keys(layer).length === 0) continue;
    accumulated = deepMerge(accumulated, layer);
  }
  if (Object.keys(flagsLayer).length > 0) {
    accumulated = deepMerge(accumulated, flagsLayer);
  }
  return accumulated;
}
function crossHostAvailable() {
  const v = process.env["GUILD_CROSS_HOST_AVAILABLE"];
  if (v === void 0) return true;
  const s = v.trim().toLowerCase();
  return !(s === "0" || s === "false" || s === "no" || s === "off");
}
function isValidInitiativeId(id) {
  if (!id || !id.trim()) return false;
  if (id.includes("\0")) return false;
  if (id.startsWith("/") || id.startsWith("\\")) return false;
  if (id.includes("/") || id.includes("\\")) return false;
  if (id === ".") return false;
  if (id === ".." || id.startsWith("..")) return false;
  if (id.includes("..")) return false;
  return true;
}
function isContainedIn(candidatePath, baseDir) {
  const resolved = path25.resolve(candidatePath);
  const resolvedBase = path25.resolve(baseDir);
  return resolved.startsWith(resolvedBase + path25.sep);
}
function initiativeIsWorkspaceScoped(workspaceRoot2, id) {
  try {
    if (!isValidInitiativeId(id)) return false;
    const registryPath = independentIndexReadPath(workspaceRoot2, "initiatives-registry.yaml");
    if (fs19.existsSync(registryPath)) {
      try {
        const raw = fs19.readFileSync(registryPath, "utf8");
        const parsed = yaml.load(raw);
        if (isPlainObject4(parsed)) {
          const list = parsed["initiatives"];
          if (Array.isArray(list)) {
            for (const entry of list) {
              if (!isPlainObject4(entry)) continue;
              const rec = entry;
              if (rec["id"] === id) {
                return rec["scope"] === "workspace";
              }
            }
          }
        }
      } catch {
        return false;
      }
    }
    const initiativesBase = path25.join(durableGuildDir(workspaceRoot2), "initiatives");
    const activePath = path25.join(
      initiativesBase,
      "active",
      id,
      "initiative.yaml"
    );
    const archivedPath = path25.join(
      initiativesBase,
      "archived",
      id,
      "initiative.yaml"
    );
    const activeBase = path25.join(initiativesBase, "active");
    const archivedBase = path25.join(initiativesBase, "archived");
    if (!isContainedIn(activePath, activeBase) && !isContainedIn(archivedPath, archivedBase)) {
      return false;
    }
    let yamlPath = null;
    if (isContainedIn(activePath, activeBase) && fs19.existsSync(activePath)) {
      yamlPath = activePath;
    } else if (isContainedIn(archivedPath, archivedBase) && fs19.existsSync(archivedPath)) {
      yamlPath = archivedPath;
    }
    if (yamlPath !== null) {
      try {
        const raw = fs19.readFileSync(yamlPath, "utf8");
        const parsed = yaml.load(raw);
        if (isPlainObject4(parsed)) {
          const doc = parsed["initiative"];
          if (isPlainObject4(doc)) {
            return doc["scope"] === "workspace";
          }
        }
      } catch {
        return false;
      }
    }
  } catch {
    return false;
  }
  return false;
}
function wasExplicitlySet(key, ...layers) {
  return layers.some((layer) => key in layer && layer[key] !== void 0);
}
function resolveSettings(opts) {
  const { cwd, flags = {} } = opts;
  const ws = discoverWorkspace(cwd);
  const sources = {};
  stampLayer(sources, DEFAULTS2, "builtin");
  sources["workspace.mode"] = "builtin";
  let wsSettings = {};
  let wsLocalSettings = {};
  if (ws !== null) {
    const wsGuildDir = durableGuildDir(ws.rootDir);
    const rawWsSettings = parseSettingsFile(path25.join(wsGuildDir, "settings.json"));
    const wsInheritable = {};
    for (const [k, v] of Object.entries(rawWsSettings)) {
      const key = k;
      if (!NON_INHERITABLE_KEYS.has(key)) {
        wsInheritable[key] = v;
      } else if (key === "initiative_default" && typeof v === "string" && v !== null) {
        if (initiativeIsWorkspaceScoped(ws.rootDir, v)) {
          wsInheritable[key] = v;
        }
      }
    }
    wsSettings = wsInheritable;
    const { workspace: _wsMode, ...wsStamp } = wsSettings;
    stampLayer(sources, wsStamp, "workspace");
    try {
      const rawWsLocal = parseLocalFile(wsGuildDir);
      const wsLocalInheritable = {};
      for (const [k, v] of Object.entries(rawWsLocal)) {
        const key = k;
        if (!NON_INHERITABLE_KEYS.has(key)) {
          wsLocalInheritable[key] = v;
        } else if (key === "initiative_default" && typeof v === "string" && v !== null) {
          if (initiativeIsWorkspaceScoped(ws.rootDir, v)) {
            wsLocalInheritable[key] = v;
          }
        }
      }
      wsLocalSettings = wsLocalInheritable;
      const { workspace: _wsLocalMode, ...wsLocalStamp } = wsLocalSettings;
      stampLayer(sources, wsLocalStamp, "workspace-local");
    } catch {
    }
  }
  const projectGuildDir = durableGuildDir(cwd);
  const projectSettings = parseSettingsFile(path25.join(projectGuildDir, "settings.json"));
  stampLayer(sources, projectSettings, "project");
  let projectLocalSettings = {};
  try {
    projectLocalSettings = parseLocalFile(projectGuildDir);
    stampLayer(sources, projectLocalSettings, "project-local");
  } catch {
  }
  stampLayer(sources, flags, "cli");
  const assembled = assembleLayers(
    [wsSettings, wsLocalSettings, projectSettings, projectLocalSettings],
    flags
  );
  const resolvedWorkspaceMode = {
    ...DEFAULTS2.workspace,
    ...projectSettings.workspace ?? {},
    ...projectLocalSettings.workspace ?? {},
    // FIX F2: project-local workspace now included
    ...flags.workspace ?? {}
  };
  assembled.workspace = resolvedWorkspaceMode;
  sources["workspace"] = sources["workspace.mode"];
  const loopsExplicit = wasExplicitlySet(
    "loops",
    wsSettings,
    wsLocalSettings,
    projectSettings,
    projectLocalSettings,
    flags
  ) && assembled.loops !== null;
  const loopCapExplicit = wasExplicitlySet(
    "loop_cap",
    wsSettings,
    wsLocalSettings,
    projectSettings,
    projectLocalSettings,
    flags
  );
  const reviewExplicit = wasExplicitlySet(
    "review",
    wsSettings,
    wsLocalSettings,
    projectSettings,
    projectLocalSettings,
    flags
  );
  if (assembled.loops) {
    for (const v of assembled.loops.split(",").map((s) => s.trim())) {
      if (!VALID_LOOPS.has(v)) {
        assembled.loops = null;
        break;
      }
    }
  }
  const loopsIsExplicit = loopsExplicit && assembled.loops !== null;
  const profile = rigorProfile(assembled.rigor);
  const applied = [];
  const overridden = [];
  let derivedReview = profile.review;
  let reviewFallback = false;
  let fallbackNote;
  if (assembled.rigor === "deep" && derivedReview === "cross" && !crossHostAvailable()) {
    derivedReview = "local";
    reviewFallback = true;
    fallbackNote = "rigor=deep implies review=cross, but the cross-host (Codex) is unavailable \u2014 fell back to review=local with a weak-independence caveat. Not a hard failure.";
  }
  if (loopsIsExplicit) {
    overridden.push("loops");
  } else {
    assembled.loops = profile.loops;
    applied.push("loops");
    if (sources.rigor !== "builtin") sources.loops = "rigor";
  }
  if (profile.loop_cap !== null) {
    if (loopCapExplicit) {
      overridden.push("loop_cap");
    } else {
      assembled.loop_cap = profile.loop_cap;
      applied.push("loop_cap");
      if (sources.rigor !== "builtin") sources.loop_cap = "rigor";
    }
  }
  if (reviewExplicit) {
    overridden.push("review");
  } else {
    assembled.review = derivedReview;
    applied.push("review");
    if (sources.rigor !== "builtin") sources.review = "rigor";
  }
  const rigorExpanded = {
    rigor: assembled.rigor,
    loops: profile.loops,
    loop_cap: profile.loop_cap,
    review: derivedReview,
    applied,
    overridden_by_explicit: overridden
  };
  if (assembled.rigor === "deep") rigorExpanded.review_implied = "cross";
  if (reviewFallback) {
    rigorExpanded.review_fallback = true;
    rigorExpanded.note = fallbackNote;
  }
  assembled._rigorExpanded = rigorExpanded;
  if (assembled.index === "off" && assembled.defaults.index.enabled !== false) {
    assembled.defaults = {
      ...assembled.defaults,
      index: { ...assembled.defaults.index, enabled: false }
    };
    sources["defaults.index.enabled"] = sources.index;
  }
  return { config: assembled, sources };
}
var fs19, path25, yaml, HOST_MODES, DEFAULTS2, VALID_TIER_HOST_KEYS, KNOWN_HOST_IDS2, VALID_LOOPS, VALID_RIGOR, VALID_REVIEW, DISPATCH_HOST_IDS, VALID_AGENT_MODE, VALID_CACHE_TTL, DEFAULTS_ALLOWED_KEYS, RESOLVER_TIER1_KEYS, VALID_CAPABILITY_KEYS;
var init_settings_reader = __esm({
  "src/domains/config/settings-reader.ts"() {
    fs19 = __toESM(require("fs"));
    path25 = __toESM(require("path"));
    init_host_registry_schema();
    init_host_id_namespace();
    init_host_profiles_validate();
    init_security();
    init_config_defaults();
    init_model_policy();
    init_kernel();
    init_workspace_manifest();
    init_state();
    yaml = loadYamlApi();
    HOST_MODES = ["read_only", "ask", "accept_edits", "auto", "bypass_all"];
    DEFAULTS2 = DEFAULTS;
    VALID_TIER_HOST_KEYS = new Set(HOST_IDS);
    KNOWN_HOST_IDS2 = new Set(HOST_IDS);
    VALID_LOOPS = /* @__PURE__ */ new Set(["none", "spec", "plan", "implementation", "all"]);
    VALID_RIGOR = /* @__PURE__ */ new Set(["quick", "standard", "deep"]);
    VALID_REVIEW = /* @__PURE__ */ new Set(["local", "cross", "off"]);
    DISPATCH_HOST_IDS = new Set(
      HOST_IDS.filter((id) => HOST_REGISTRY_ROWS[id].dispatch_selectable === true)
    );
    VALID_AGENT_MODE = /* @__PURE__ */ new Set(["team", "agent", "subagent", "auto"]);
    VALID_CACHE_TTL = /* @__PURE__ */ new Set(["1h", "5m", "off"]);
    DEFAULTS_ALLOWED_KEYS = /* @__PURE__ */ new Set([
      "auto_learn",
      "adversarial",
      "team",
      "review_workflow",
      "skill_policy",
      "gates",
      "wiki",
      "quality",
      "reporting",
      "index",
      "cross_host",
      "retry",
      "resume",
      // R-016
      "heartbeat_timeout_ms",
      // R-017
      "capability_manifest_ttl_s",
      // R-018
      "allowed_tools",
      // R-020
      "update",
      // plugin-update-lifecycle AC-6
      "lean_lead",
      "lifecycle_gate",
      // rf-wi-01 (G1)
      "dispatch"
      // #93: { block_unmarked_lanes: bool }
    ]);
    RESOLVER_TIER1_KEYS = sealSet([
      "rigor",
      "auto_approve",
      "review",
      "host",
      "host_mode",
      "roles",
      "host_profiles",
      "initiative_default",
      "index",
      "record_status_runs",
      "codex_skip_enforcement",
      "agent_mode",
      "workspace",
      "models",
      "security",
      "secrets_policy",
      "mcp",
      "capability",
      // S5 (cap-loc-D04) — capability localization policy
      "statusline",
      // R-009
      "adversarial_review_provider",
      // R-008
      "loops",
      "loop_cap",
      "codex_cap",
      "defaults",
      "model_policy",
      // T5 dynamic-host-model-routing: guild.model_policy.v2 (optional closed key)
      "lifetime",
      // run and memory lifetimes (lifetime-policy.ts)
      "embeddings",
      // hybrid-recall embedder and egress consent (embeddings-policy.ts)
      "remote_store",
      // team store and its egress consent (remote-store-policy.ts)
      "knowledge",
      // knowledge store query sizes (knowledge-policy.ts)
      "runtime"
      // hook launcher runtime, read by hooks/guild-hook.sh (runtime-policy.ts)
    ], "RESOLVER_TIER1_KEYS");
    VALID_CAPABILITY_KEYS = /* @__PURE__ */ new Set([
      "resolver_mode",
      "suggestion_budget",
      "starter_roles",
      "auto_create_policy"
    ]);
  }
});

// src/domains/config/settings-resolver.ts
function telemetryApi() {
  if (_telemetryApi !== null) return _telemetryApi;
  if (__filename.endsWith(".ts")) {
    const sourceBarrel = path26.join(__dirname, "..", "telemetry");
    _telemetryApi = require(sourceBarrel);
    return _telemetryApi;
  }
  const sibling = path26.join(__dirname, "telemetry-api.js");
  if (fs20.existsSync(sibling)) {
    _telemetryApi = require(sibling);
    return _telemetryApi;
  }
  for (let dir = path26.dirname(__dirname); ; ) {
    const isPackageRoot = fs20.existsSync(path26.join(dir, "runtime")) || fs20.existsSync(path26.join(dir, ".claude-plugin")) || fs20.existsSync(path26.join(dir, ".codex-plugin")) || fs20.existsSync(path26.join(dir, "guild.inventory.json"));
    if (isPackageRoot) {
      const chunk = path26.join(dir, "runtime", "scripts", "telemetry-api.js");
      if (!fs20.existsSync(chunk)) {
        throw new Error(
          `guild: runtime/scripts/telemetry-api.js missing from package root ${dir} \u2014 incomplete package; run \`bun run compile\` (KTD10 fail-closed)`
        );
      }
      _telemetryApi = require(chunk);
      return _telemetryApi;
    }
    const parent = path26.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    `guild: no package root found above ${__dirname} for telemetry-api.js (KTD10 fail-closed)`
  );
}
function resolveSettings2(opts) {
  const t0 = Date.now();
  const result = resolveSettings(opts);
  const { cwd, flags = {} } = opts;
  const _traceRunId = process.env["GUILD_RUN_ID"] ?? "";
  const _traceRunDir = _traceRunId && cwd ? path26.join(durableGuildDir(cwd), "runs", _traceRunId) : void 0;
  const _telemetry = _traceRunDir ? telemetryApi() : null;
  try {
    const assembled = result.config;
    if (_traceRunDir && _telemetry) {
      const _fingerprint = crypto4.createHash("sha256").update(JSON.stringify(assembled)).digest("hex").slice(0, 16);
      const sources = result.sources;
      _telemetry.emitTraceEvent(
        _telemetry.makeConfigResolutionEvent({
          ts: (/* @__PURE__ */ new Date()).toISOString(),
          run_id: _traceRunId,
          lane_id: process.env["GUILD_LANE_ID"] ?? "",
          rigor: String(assembled.rigor ?? "standard"),
          agent_mode: String(assembled.agent_mode ?? "default"),
          layers: {
            workspace: Object.values(sources).some((s) => s === "workspace"),
            workspace_local: Object.values(sources).some((s) => s === "workspace-local"),
            project: Object.values(sources).some((s) => s === "project"),
            project_local: Object.values(sources).some((s) => s === "project-local"),
            rigor: assembled._rigorExpanded?.rigor ?? null,
            cli: Object.keys(flags).length > 0
          },
          duration_ms: Date.now() - t0,
          config_fingerprint: _fingerprint
        }),
        _traceRunDir
      );
    }
  } catch {
  }
  return result;
}
var fs20, path26, crypto4, _telemetryApi;
var init_settings_resolver = __esm({
  "src/domains/config/settings-resolver.ts"() {
    fs20 = __toESM(require("fs"));
    path26 = __toESM(require("path"));
    crypto4 = __toESM(require("crypto"));
    init_settings_reader();
    init_settings_reader();
    init_state();
    _telemetryApi = null;
  }
});

// src/domains/config/workspace-mode.ts
var init_workspace_mode = __esm({
  "src/domains/config/workspace-mode.ts"() {
    init_settings_resolver();
  }
});

// src/domains/config/tier-model.ts
function normalizeTierValue(v) {
  if (typeof v === "string") {
    const t = v.trim();
    return t ? { model: t } : { model: null };
  }
  if (typeof v === "object" && v !== null && !Array.isArray(v)) {
    const o = v;
    if (typeof o["model"] === "string" && o["model"].trim()) {
      const out = { model: o["model"].trim() };
      if (typeof o["effort"] === "string") out.effort = o["effort"];
      if (typeof o["reasoning"] === "string") out.reasoning = o["reasoning"];
      if (typeof o["thinking"] === "string") out.thinking = o["thinking"];
      if (typeof o["verbosity"] === "string") out.verbosity = o["verbosity"];
      return out;
    }
  }
  return { model: null };
}
function resolveTierModel(tiers, tier, host) {
  if (typeof tiers !== "object" || tiers === null || Array.isArray(tiers)) {
    return { model: null };
  }
  const entry = tiers[tier];
  if (entry === null || entry === void 0) return { model: null };
  if (typeof entry === "string") return normalizeTierValue(entry);
  if (typeof entry !== "object" || Array.isArray(entry)) return { model: null };
  const hostMap = entry;
  const canonical = normalizeHostId(host);
  if (canonical && canonical in hostMap) return normalizeTierValue(hostMap[canonical]);
  return normalizeTierValue(hostMap[host]);
}
var init_tier_model = __esm({
  "src/domains/config/tier-model.ts"() {
    init_host_id_namespace();
  }
});

// src/domains/config/catalog-cache.ts
var MODEL_CATALOG_CACHE_DIRNAME, MODEL_CATALOG_CACHE_REL_SEGMENTS, MODEL_CATALOG_CACHE_REL, CACHE_KEY_COMPONENTS;
var init_catalog_cache = __esm({
  "src/domains/config/catalog-cache.ts"() {
    init_state();
    MODEL_CATALOG_CACHE_DIRNAME = "model-catalog";
    MODEL_CATALOG_CACHE_REL_SEGMENTS = Object.freeze([".guild", "indexes", MODEL_CATALOG_CACHE_DIRNAME]);
    MODEL_CATALOG_CACHE_REL = MODEL_CATALOG_CACHE_REL_SEGMENTS.join("/");
    CACHE_KEY_COMPONENTS = Object.freeze([
      "target_id",
      "family",
      "surface",
      "provider_kind",
      "auth_mode",
      "account_fingerprint",
      "endpoint_fingerprint",
      "org_fingerprint",
      "tool_version",
      "adapter_id",
      "adapter_version",
      "run_scope"
    ]);
  }
});

// src/domains/config/compatibility-usage.ts
var COMPATIBILITY_ASSET_KINDS, COMPATIBILITY_READ_REASONS, BENIGN_COMPATIBILITY_READ_REASONS, DEPENDENCE_COMPATIBILITY_READ_REASONS, BENIGN_REASON_SET, READ_REASON_SET, ASSET_KIND_SET, RESOLVER_MODE_SET;
var init_compatibility_usage = __esm({
  "src/domains/config/compatibility-usage.ts"() {
    init_config_defaults();
    COMPATIBILITY_ASSET_KINDS = Object.freeze([
      "shipped_template",
      "shipped_domain_skill"
    ]);
    COMPATIBILITY_READ_REASONS = Object.freeze([
      "no_project_definition",
      "explicit_legacy_mode",
      "rollback",
      "mint_source",
      "shadow_comparison"
    ]);
    BENIGN_COMPATIBILITY_READ_REASONS = Object.freeze(["mint_source", "shadow_comparison"]);
    DEPENDENCE_COMPATIBILITY_READ_REASONS = Object.freeze(
      COMPATIBILITY_READ_REASONS.filter(
        (r) => !BENIGN_COMPATIBILITY_READ_REASONS.includes(r)
      )
    );
    BENIGN_REASON_SET = new Set(BENIGN_COMPATIBILITY_READ_REASONS);
    READ_REASON_SET = new Set(COMPATIBILITY_READ_REASONS);
    ASSET_KIND_SET = new Set(COMPATIBILITY_ASSET_KINDS);
    RESOLVER_MODE_SET = new Set(CAPABILITY_RESOLVER_MODES);
  }
});

// src/domains/config/resolver-mode.ts
var RESOLVER_AUTHORITIES, CAPABILITY_RESOLUTION_INTENTS, MODE_POLICIES, RESOLVER_MODE_POLICIES, MODE_RANK, RESOLVER_MODE_FAILURES, RESOLVER_MODE_FAILURE_SET, MODE_TRANSITION_DIRECTIONS;
var init_resolver_mode = __esm({
  "src/domains/config/resolver-mode.ts"() {
    init_compatibility_usage();
    RESOLVER_AUTHORITIES = Object.freeze(["legacy", "project-local"]);
    CAPABILITY_RESOLUTION_INTENTS = Object.freeze([
      /** A live lane needs this definition to run. */
      "dispatch",
      /** Minting a project-local role FROM a shipped template. The migration WORKING. */
      "mint",
      /** The A-side of a shadow comparison. Also the migration working. */
      "shadow_compare",
      /** Replaying a historical run record against the compatibility surface. */
      "replay",
      /** A deliberate return to the legacy path after a failed adoption. */
      "rollback"
    ]);
    MODE_POLICIES = /* @__PURE__ */ new Map([
      [
        "legacy",
        Object.freeze({
          mode: "legacy",
          authority: "legacy",
          project_resolver_runs: false,
          capability_writes_permitted: false,
          project_side_effects_permitted: false,
          compatibility_available: true,
          compatibility_intents: Object.freeze([
            "dispatch",
            "mint",
            "replay",
            "rollback"
          ]),
          local_creation_permitted: false,
          profiles_emitted: false
        })
      ],
      [
        "observe",
        Object.freeze({
          mode: "observe",
          authority: "legacy",
          project_resolver_runs: true,
          // THE defining constraint of observe. D03's advance condition is a
          // before/after tree hash proving zero live writes; a policy that permitted
          // writes here would make that condition unprovable by construction.
          capability_writes_permitted: false,
          project_side_effects_permitted: false,
          compatibility_available: true,
          compatibility_intents: Object.freeze([
            "dispatch",
            "mint",
            "replay",
            "rollback"
          ]),
          local_creation_permitted: false,
          profiles_emitted: true
        })
      ],
      [
        "shadow",
        Object.freeze({
          mode: "shadow",
          authority: "legacy",
          project_resolver_runs: true,
          // Local creation is a HUMAN authority event, so it is permitted; but the
          // project-local RESOLVER still may not originate a mint or a dispatch. The
          // two are deliberately separate flags: collapsing them would either block
          // the approvals the phase exists to collect, or let the shadow side act.
          capability_writes_permitted: true,
          project_side_effects_permitted: false,
          compatibility_available: true,
          compatibility_intents: Object.freeze([
            "dispatch",
            "mint",
            "shadow_compare",
            "replay",
            "rollback"
          ]),
          local_creation_permitted: true,
          profiles_emitted: true
        })
      ],
      [
        "project-local",
        Object.freeze({
          mode: "project-local",
          authority: "project-local",
          project_resolver_runs: true,
          capability_writes_permitted: true,
          project_side_effects_permitted: true,
          compatibility_available: true,
          // NOT `dispatch`. A live dispatch with no project definition must FAIL
          // TYPED, not quietly read a shipped template — that silent read is the
          // exact behaviour the mode exists to end.
          compatibility_intents: Object.freeze(["replay", "rollback", "mint"]),
          local_creation_permitted: true,
          profiles_emitted: true
        })
      ],
      [
        "strict",
        Object.freeze({
          mode: "strict",
          authority: "project-local",
          project_resolver_runs: true,
          capability_writes_permitted: true,
          project_side_effects_permitted: true,
          // The end state: the surface is gone. No intent reaches it, including
          // replay — a strict project that still needs to replay history must step
          // back down the ladder deliberately, which is a recorded mode change.
          compatibility_available: false,
          compatibility_intents: Object.freeze([]),
          local_creation_permitted: true,
          profiles_emitted: true
        })
      ]
    ]);
    RESOLVER_MODE_POLICIES = Object.freeze(
      // Built from the PRIVATE policy map's own keys, NOT from the mutable exported
      // ladder — same reasoning as MODE_RANK below (CODEX #8).
      Object.fromEntries([...MODE_POLICIES].map(([m, p]) => [m, p]))
    );
    MODE_RANK = new Map(
      [...MODE_POLICIES.keys()].map((m, i) => [m, i])
    );
    RESOLVER_MODE_FAILURES = Object.freeze([
      /** The request itself was malformed (proxy, accessor, unknown key, bad scalar). */
      "invalid_request",
      /** `mode` is not a member of the ladder. NEVER coerced to the default. */
      "unknown_mode",
      /** No project-local definition exists, and the mode does not permit a compatibility read. */
      "no_project_definition",
      /** The mode has no compatibility surface at all (strict). */
      "compatibility_unavailable_in_mode",
      /** The surface exists, but not for this intent (e.g. `dispatch` under project-local). */
      "intent_not_permitted_in_mode",
      /** Neither a project definition nor a compatibility asset was supplied. */
      "no_definition_anywhere",
      /** The mode forbids the write this request would require. */
      "write_not_permitted_in_mode",
      /** A mode transition that skips rungs without an explicit acknowledgement. */
      "transition_skips_rungs",
      /** A downward transition without a recorded reason. */
      "transition_regresses_without_reason",
      /** Source and target are the same rung. */
      "transition_is_noop"
    ]);
    RESOLVER_MODE_FAILURE_SET = new Set(RESOLVER_MODE_FAILURES);
    MODE_TRANSITION_DIRECTIONS = Object.freeze(["advance", "regress"]);
  }
});

// src/domains/config/compatibility-catalog.ts
var SHIPPED_TEMPLATE_COUNT, SHIPPED_DOMAIN_SKILL_IDS, SHIPPED_DOMAIN_SKILL_COUNT, SHIPPED_COMPATIBILITY_ASSET_COUNT, COMPATIBILITY_ASSET_ROOTS, COMPATIBILITY_DEPRECATION_STATES, DEPRECATION_STATE_SET;
var init_compatibility_catalog = __esm({
  "src/domains/config/compatibility-catalog.ts"() {
    init_compatibility_usage();
    init_resolver_mode();
    SHIPPED_TEMPLATE_COUNT = 15;
    SHIPPED_DOMAIN_SKILL_IDS = Object.freeze([
      "architect-adr-writer",
      "architect-systems-design",
      "architect-tradeoff-matrix",
      "backend-api-contract",
      "backend-data-layer",
      "backend-migration-writer",
      "backend-service-integration",
      "copywriter-email-sequences",
      "copywriter-long-form",
      "copywriter-product-microcopy",
      "copywriter-voice-guide",
      "devops-ci-cd-pipeline",
      "devops-incident-runbook",
      "devops-infrastructure-as-code",
      "devops-observability-setup",
      "doc-writer-doc-site",
      "doc-writer-onboarding-doc",
      "doc-writer-product-guide",
      "doc-writer-readme",
      "frontend-a11y",
      "frontend-bundler-config",
      "frontend-react",
      "frontend-state-management",
      "marketing-ab-copy-variants",
      "marketing-campaign-brief",
      "marketing-launch-plan",
      "marketing-positioning",
      "mobile-android-kotlin",
      "mobile-ios-swift",
      "mobile-performance-tuning",
      "mobile-react-native",
      "qa-flaky-test-hunter",
      "qa-property-based-tests",
      "qa-snapshot-tests",
      "qa-test-strategy",
      "researcher-comparison-table",
      "researcher-deep-dive",
      "researcher-paper-digest",
      "sales-cold-outreach",
      "sales-discovery-framework",
      "sales-follow-up-sequence",
      "sales-proposal-writer",
      "security-auth-flow-review",
      "security-dependency-audit",
      "security-secrets-scan",
      "security-threat-modeling",
      "seo-internal-linking",
      "seo-keyword-research",
      "seo-on-page-optimization",
      "seo-technical-audit",
      "social-media-content-calendar",
      "social-media-engagement-templates",
      "social-media-platform-post",
      "social-media-thread",
      "technical-writer-api-docs",
      "technical-writer-release-notes",
      "technical-writer-tutorial",
      "technical-writer-user-manual"
    ]);
    SHIPPED_DOMAIN_SKILL_COUNT = SHIPPED_DOMAIN_SKILL_IDS.length;
    SHIPPED_COMPATIBILITY_ASSET_COUNT = SHIPPED_TEMPLATE_COUNT + SHIPPED_DOMAIN_SKILL_COUNT;
    COMPATIBILITY_ASSET_ROOTS = Object.freeze({
      shipped_template: "templates/specialists",
      shipped_domain_skill: "skills/specialists"
    });
    COMPATIBILITY_DEPRECATION_STATES = Object.freeze([
      "active",
      "deprecated",
      "removal_cleared"
    ]);
    DEPRECATION_STATE_SET = new Set(COMPATIBILITY_DEPRECATION_STATES);
  }
});

// src/domains/config/confirmation-arbiter.ts
var CONFIRMATION_KEY_COMPONENTS;
var init_confirmation_arbiter = __esm({
  "src/domains/config/confirmation-arbiter.ts"() {
    CONFIRMATION_KEY_COMPONENTS = Object.freeze([
      "run_id",
      "purpose",
      "target_id",
      "policy_hash",
      "catalog_hash",
      "fallback_hash"
    ]);
  }
});

// src/domains/config/independence-predicates.ts
var init_independence_predicates = __esm({
  "src/domains/config/independence-predicates.ts"() {
  }
});

// src/domains/config/independence-record.ts
var init_independence_record = __esm({
  "src/domains/config/independence-record.ts"() {
    init_independence_predicates();
    init_state();
  }
});

// src/domains/config/model-catalog.ts
var EVIDENCE_STATES, NO_LISTING_GROUNDING, LISTING_AUTHORITY, LEGAL_EVIDENCE_TRANSITIONS;
var init_model_catalog = __esm({
  "src/domains/config/model-catalog.ts"() {
    init_catalog_cache();
    init_kernel();
    EVIDENCE_STATES = Object.freeze(["available", "advertised", "unknown", "unavailable"]);
    NO_LISTING_GROUNDING = Object.freeze({
      ceiling: "advertised",
      available_grounding: null
    });
    LISTING_AUTHORITY = Object.freeze({
      // The ONLY row carrying the /v1/models availability contract (matrix §3 [C2]).
      "claude-api": Object.freeze({
        ceiling: "available",
        available_grounding: Object.freeze({ adapter_id: "claude-api-models", source: "contract_api_list" })
      }),
      // Interactive-only picker; honest-unknown row — a picker listing can NEVER ground available.
      "claude-cli-subscription": NO_LISTING_GROUNDING,
      "claude-app": NO_LISTING_GROUNDING,
      "claude-web": NO_LISTING_GROUNDING,
      // Gateways: gateway-NATIVE evidence only, none evidenced today (§6 gateway rule) —
      // a listing caps at static-hint/native advertised; only §4 dispatch evidence upgrades.
      "claude-gateway-bedrock": NO_LISTING_GROUNDING,
      "claude-gateway-vertex": NO_LISTING_GROUNDING,
      "claude-gateway-foundry": NO_LISTING_GROUNDING,
      // Codex auth-list surfaces: entitlement semantics contractually undefined.
      "codex-app-server": NO_LISTING_GROUNDING,
      "codex-cli-chatgpt": NO_LISTING_GROUNDING,
      "codex-cli-api-key": NO_LISTING_GROUNDING,
      "openai-api": NO_LISTING_GROUNDING
    });
    LEGAL_EVIDENCE_TRANSITIONS = sealSet([
      "unknown->advertised",
      "unknown->available",
      "advertised->available",
      "advertised->unavailable",
      "available->unavailable",
      "advertised->unknown",
      "available->unknown",
      "unavailable->unknown"
    ]);
  }
});

// src/domains/config/model-resolver.ts
var FALLBACK_FAILURE_TAXONOMY, RESOLUTION_STATUSES;
var init_model_resolver = __esm({
  "src/domains/config/model-resolver.ts"() {
    init_state();
    init_kernel();
    init_model_catalog();
    init_model_policy();
    FALLBACK_FAILURE_TAXONOMY = Object.freeze({
      model_overloaded: true,
      model_unavailable: true,
      server_nonretryable: true,
      auth_error: false,
      billing_error: false,
      rate_limited: false,
      request_invalid: false,
      transport_error: false,
      policy_refusal: false
    });
    RESOLUTION_STATUSES = Object.freeze([
      "served",
      "fallback_served",
      "exhausted",
      "user_declined",
      "failed_closed",
      "interrupted"
    ]);
  }
});

// src/domains/config/model-inspect.ts
var init_model_inspect = __esm({
  "src/domains/config/model-inspect.ts"() {
    init_model_resolver();
    init_independence_predicates();
  }
});

// src/domains/config/inspection-persist.ts
var init_inspection_persist = __esm({
  "src/domains/config/inspection-persist.ts"() {
    init_model_inspect();
    init_state();
  }
});

// src/domains/config/routing-rollout.ts
var ROUTING_FLAG_KEYS, ROUTING_FLAG_DEFAULTS, FLAG_GROUPS;
var init_routing_rollout = __esm({
  "src/domains/config/routing-rollout.ts"() {
    init_kernel();
    init_state();
    ROUTING_FLAG_KEYS = Object.freeze([
      "model_routing.identity_v2",
      "model_routing.binding_enforce",
      "model_routing.discovery",
      "model_routing.inspect",
      "model_routing.shadow",
      "model_routing.enabled",
      "teams.proposal_v2"
    ]);
    ROUTING_FLAG_DEFAULTS = Object.freeze({
      "model_routing.identity_v2": "on",
      "model_routing.binding_enforce": "on",
      "model_routing.discovery": "on",
      "model_routing.inspect": "on",
      "model_routing.shadow": "off",
      "model_routing.enabled": "off",
      "teams.proposal_v2": "on"
    });
    FLAG_GROUPS = Object.freeze({
      model_routing: [
        "identity_v2",
        "binding_enforce",
        "discovery",
        "inspect",
        "shadow",
        "enabled"
      ],
      teams: ["proposal_v2"]
    });
  }
});

// src/domains/config/models-command.ts
var MODELS_COMMAND_USAGE;
var init_models_command = __esm({
  "src/domains/config/models-command.ts"() {
    init_session_context();
    init_security();
    init_catalog_cache();
    init_model_inspect();
    init_session_binding();
    init_routing_rollout();
    init_state();
    init_state();
    MODELS_COMMAND_USAGE = [
      "usage: guild models inspect [--cwd <repo-root>] [--run-id <id>] [--json]",
      "",
      "  inspect   READ-ONLY view of this run's model routing: identity trust, target",
      "            evidence, catalog age, policy path, selection, fallbacks, actual",
      "            model, independence and degradation - with honest unknowns.",
      "",
      "  --cwd     repo root that owns .guild/ (default: process cwd)",
      "  --run-id  inspect this run (default: the intake candidate run, labeled)",
      "  --json    emit the same view model as JSON instead of text"
    ].join("\n");
  }
});

// src/domains/config/inspection-record.ts
var init_inspection_record = __esm({
  "src/domains/config/inspection-record.ts"() {
    init_model_inspect();
    init_inspection_persist();
    init_models_command();
  }
});

// src/domains/config/policy-migration.ts
var LEGACY_FILLABLE_PURPOSES;
var init_policy_migration = __esm({
  "src/domains/config/policy-migration.ts"() {
    init_model_policy();
    init_state();
    LEGACY_FILLABLE_PURPOSES = Object.freeze(["general", "implementation"]);
  }
});

// src/domains/config/purpose-provenance.ts
var AUTHORITATIVE_PURPOSE_SOURCES;
var init_purpose_provenance = __esm({
  "src/domains/config/purpose-provenance.ts"() {
    init_model_policy();
    AUTHORITATIVE_PURPOSE_SOURCES = Object.freeze([
      "skill_metadata",
      "registry_metadata",
      "lane_lock",
      "broker_gate"
    ]);
  }
});

// src/domains/config/tier-defaults.ts
var init_tier_defaults = __esm({
  "src/domains/config/tier-defaults.ts"() {
    init_host_registry_schema();
    init_host_id_namespace();
  }
});

// src/domains/config/rank.ts
var init_rank = __esm({
  "src/domains/config/rank.ts"() {
    init_host_id_namespace();
    init_tier_defaults();
  }
});

// src/domains/config/role-model-schema.ts
var ROLES, ROLE_STRENGTHS, ROLE_SET, STRENGTH_SET, HOST_ID_SET3;
var init_role_model_schema = __esm({
  "src/domains/config/role-model-schema.ts"() {
    init_host_registry_schema();
    ROLES = Object.freeze(["host", "advisory", "adversarial"]);
    ROLE_STRENGTHS = Object.freeze(["strong", "weak"]);
    ROLE_SET = new Set(ROLES);
    STRENGTH_SET = new Set(ROLE_STRENGTHS);
    HOST_ID_SET3 = new Set(HOST_IDS);
  }
});

// src/domains/config/role-resolver.ts
var ADVISORY_SUBSTRATES;
var init_role_resolver = __esm({
  "src/domains/config/role-resolver.ts"() {
    init_host_registry_schema();
    init_role_model_schema();
    ADVISORY_SUBSTRATES = Object.freeze([
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      "claude-code-app",
      "claude-code-web",
      "codex-app",
      "claude-ai-connector",
      // Legacy substrate labels accepted for older records.
      "claude",
      "codex",
      ".agents",
      "pi",
      "antigravity"
    ]);
  }
});

// src/domains/config/tiebreak.ts
var init_tiebreak = __esm({
  "src/domains/config/tiebreak.ts"() {
    init_rank();
  }
});

// src/domains/config/router.ts
var init_router = __esm({
  "src/domains/config/router.ts"() {
    init_tier_model();
    init_rank();
    init_tiebreak();
  }
});

// src/domains/config/compose-prompt.ts
var MODEL_FAMILIES, HOST_FAMILY_TOKENS_PROMPT, HOST_FAMILY_RE, YOU_ARE_HOST_RE, USING_GUILD_BASE_RELS;
var init_compose_prompt = __esm({
  "src/domains/config/compose-prompt.ts"() {
    MODEL_FAMILIES = Object.freeze(["anthropic", "openai", "google"]);
    HOST_FAMILY_TOKENS_PROMPT = Object.freeze([
      "claude",
      "codex",
      "cursor",
      "gemini",
      "copilot",
      "windsurf",
      "aider",
      "antigravity",
      "cline",
      "zed"
    ]);
    HOST_FAMILY_RE = new RegExp(`\\b(${HOST_FAMILY_TOKENS_PROMPT.join("|")})\\b`, "i");
    YOU_ARE_HOST_RE = new RegExp(
      `\\byou(?:'re| are)\\s+(?:an?\\s+)?(${HOST_FAMILY_TOKENS_PROMPT.join("|")})\\b`,
      "i"
    );
    USING_GUILD_BASE_RELS = Object.freeze([
      "skills/meta/using-guild/SKILL.md",
      "skills/meta/using-guild/SKILL.src.md",
      // AGENTS.md-layout packages (Antigravity, Pi, ...) ship the skill tree here.
      ".agents/skills/guild/meta/using-guild/SKILL.md",
      ".agents/skills/guild/meta/using-guild/SKILL.src.md"
    ]);
  }
});

// src/domains/config/team-prompt.ts
var init_team_prompt = __esm({
  "src/domains/config/team-prompt.ts"() {
    init_host_id_namespace();
  }
});

// src/domains/config/init-scaffold-manifest.ts
var STANDARD_ROOT_FLOOR, WORKSPACE_EXTRAS, singleProject, workspaceRoot, repairRequired;
var init_init_scaffold_manifest = __esm({
  "src/domains/config/init-scaffold-manifest.ts"() {
    init_kernel();
    STANDARD_ROOT_FLOOR = deepFreeze([
      {
        path: ".guild/guild.yaml",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: true,
        version: "guild.root.v1",
        description: "Guild root identity and kind (workspace or project)."
      },
      {
        path: ".guild/init/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Holds per-run init records (.guild/init/<slug>.md). The dir is the requirement; the slug file is per-run."
      },
      {
        path: ".guild/wiki/index.md",
        kind: "file",
        source: "template",
        clobber: "never",
        repair_required: false,
        version: "guild.wiki_index.v1",
        lazy: true,
        description: "Wiki entrypoint; user-authored knowledge accretes here."
      },
      {
        path: ".guild/knowledge/sources/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: 'Ingested source blobs \u2014 GuildStorage.definition("sources", <id>) (KTD47/R59). Replaces the retired raw tree.'
      },
      {
        path: ".guild/config/project.json",
        kind: "file",
        source: "generated",
        clobber: "reconcile-only",
        repair_required: true,
        version: "guild.policy_config.v1",
        description: "Project POLICY config \u2014 the closed key set only (KTD22). Host family, host id, and concrete model names are refused here at write AND at read; they are session state on the run record."
      },
      {
        path: ".guild/settings.json",
        kind: "file",
        source: "generated",
        clobber: "reconcile-only",
        repair_required: true,
        version: "guild.settings.v2",
        description: "Project settings. ONLY config reconcile/sync/repair + scoped write APIs may change it (never init/repair wholesale)."
      },
      {
        path: ".guild/knowledge/candidates/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Human-gated knowledge promotion candidates."
      },
      {
        path: ".guild/memory/summaries/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Durable summarized memory promoted from runs."
      },
      {
        path: ".guild/memory/lessons/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Reusable lessons promoted from reflections and run analysis."
      },
      {
        path: ".guild/initiatives/active/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Active initiative records."
      },
      {
        path: ".guild/initiatives/archived/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Archived initiative records."
      },
      {
        path: ".guild/initiatives/registry.yaml",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.initiatives_registry.v1",
        lazy: true,
        description: "Initiative registry for this Guild root."
      },
      {
        path: ".guild/runs/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Run records and replay evidence."
      },
      {
        path: ".guild/teams/registry.yaml",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.teams_registry.v1",
        lazy: true,
        description: "Reusable team composition registry."
      },
      {
        path: ".guild/artifacts/reports/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Shared reports not yet promoted to wiki/memory."
      },
      {
        path: ".guild/artifacts/audits/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Shared audit outputs."
      },
      {
        path: ".guild/artifacts/handoffs/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Shared handoff artifacts."
      },
      {
        path: ".guild/artifacts/generated/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Generated artifacts reviewed for sharing."
      },
      {
        path: ".guild/workspace/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Workspace relationship files; inert for standalone projects."
      },
      {
        path: ".guild/tools/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Project tool definitions (tool.yaml + script), run by guild tool run after approval."
      },
      {
        path: ".guild/programs/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Multi-wave program manifests (programs/<slug>/manifest.json)."
      }
    ]);
    WORKSPACE_EXTRAS = deepFreeze([
      {
        path: ".guild/config/workspace.json",
        kind: "file",
        source: "generated",
        clobber: "reconcile-only",
        repair_required: true,
        version: "guild.policy_config.v1",
        description: "Workspace POLICY config \u2014 the closed key set only (KTD22), inherited by children. Host and model identity are refused here; they are bound per session on the run record."
      },
      {
        path: ".guild/workspace.json",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: true,
        version: "guild.workspace.v1",
        description: "Workspace federation manifest. Its presence + is_workspace:true is what makes this root a workspace_root."
      },
      {
        path: ".guild/workspace/workspace.yaml",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: true,
        version: "guild.workspace_root.v1",
        description: "Human-readable workspace root descriptor."
      },
      {
        path: ".guild/workspace/children.yaml",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.workspace_children.v1",
        lazy: true,
        description: "Workspace child project registry."
      },
      {
        path: ".guild/workspace/relationships.yaml",
        kind: "file",
        source: "generated",
        clobber: "never",
        repair_required: false,
        version: "guild.workspace_relationships.v1",
        lazy: true,
        description: "Cross-project relationship and release-coupling registry."
      },
      {
        path: ".guild/workspace-knowledge/",
        kind: "dir",
        source: "empty-dir",
        clobber: "never",
        repair_required: false,
        lazy: true,
        description: "Cross-project coordination knowledge (workspace-only)."
      }
    ]);
    singleProject = Object.freeze([...STANDARD_ROOT_FLOOR]);
    workspaceRoot = Object.freeze([...STANDARD_ROOT_FLOOR, ...WORKSPACE_EXTRAS]);
    repairRequired = Object.freeze(
      STANDARD_ROOT_FLOOR.filter((e) => e.repair_required)
    );
  }
});

// src/domains/config/init-config-copy.ts
var init_init_config_copy = __esm({
  "src/domains/config/init-config-copy.ts"() {
  }
});

// src/domains/config/host-open-preflight.ts
var CLI_NATIVE_HOSTS;
var init_host_open_preflight = __esm({
  "src/domains/config/host-open-preflight.ts"() {
    init_kernel();
    init_init_scaffold_manifest();
    init_workspace_manifest();
    init_init_config_copy();
    init_state();
    CLI_NATIVE_HOSTS = sealSet([
      "claude-code-cli",
      "codex-cli",
      "pi-cli",
      "antigravity-cli",
      "agents-file",
      // verified-multi-host new-CLI hosts
      "cursor",
      "github-copilot",
      "opencode",
      "rovo-dev",
      // verified-multi-host new-IDE hosts (file surface, agents-file bound)
      "kiro",
      "qoder",
      "trae",
      // 3.4.0 documented hosts (AGENTS.md package)
      "gemini-cli",
      "devin-desktop",
      "factory-droid",
      "qwen-code",
      "cline",
      "amp",
      "goose",
      "aider"
    ], "CLI_NATIVE_HOSTS");
  }
});

// src/domains/config/tool-host-gate.ts
var init_tool_host_gate = __esm({
  "src/domains/config/tool-host-gate.ts"() {
    init_host_registry();
    init_host_id_namespace();
    init_session_binding();
  }
});

// src/domains/config/lifetime-policy.ts
var DEFAULT_LIFETIME_POLICY;
var init_lifetime_policy = __esm({
  "src/domains/config/lifetime-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_LIFETIME_POLICY = Object.freeze({ ...DEFAULTS.lifetime });
  }
});

// src/domains/config/embeddings-policy.ts
var DEFAULT_EMBEDDINGS_POLICY;
var init_embeddings_policy = __esm({
  "src/domains/config/embeddings-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_EMBEDDINGS_POLICY = Object.freeze({
      ...DEFAULTS.embeddings,
      consented_destinations: Object.freeze([...DEFAULTS.embeddings.consented_destinations])
    });
  }
});

// src/domains/config/knowledge-policy.ts
var DEFAULT_KNOWLEDGE_POLICY;
var init_knowledge_policy = __esm({
  "src/domains/config/knowledge-policy.ts"() {
    init_state();
    init_config_defaults();
    DEFAULT_KNOWLEDGE_POLICY = Object.freeze({ ...DEFAULTS.knowledge });
  }
});

// src/domains/config/runtime-policy.ts
var DEFAULT_RUNTIME_POLICY;
var init_runtime_policy = __esm({
  "src/domains/config/runtime-policy.ts"() {
    init_config_defaults();
    DEFAULT_RUNTIME_POLICY = Object.freeze({ ...DEFAULTS.runtime });
  }
});

// src/domains/config/remote-store-policy.ts
function remoteStorePolicyFrom(block) {
  const b = block !== null && typeof block === "object" && !Array.isArray(block) ? block : {};
  const d = DEFAULT_REMOTE_STORE_POLICY;
  const consent = Array.isArray(b["consented_destinations"]) ? b["consented_destinations"].filter(str) : d.consented_destinations;
  return Object.freeze({
    provider: str(b["provider"]) && PROVIDERS.includes(b["provider"]) ? b["provider"] : d.provider,
    url: str(b["url"]) ? b["url"].trim() : d.url,
    namespace: str(b["namespace"]) ? b["namespace"].trim() : d.namespace,
    repo_id: str(b["repo_id"]) ? b["repo_id"].trim() : d.repo_id,
    user: str(b["user"]) ? b["user"].trim() : d.user,
    credential_env: str(b["credential_env"]) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(b["credential_env"]) ? b["credential_env"] : d.credential_env,
    query_deadline_ms: posInt(b["query_deadline_ms"]) ? b["query_deadline_ms"] : d.query_deadline_ms,
    retention_seconds: posInt(b["retention_seconds"]) ? b["retention_seconds"] : d.retention_seconds,
    max_sensitivity: str(b["max_sensitivity"]) && SENSITIVITIES.includes(b["max_sensitivity"]) ? b["max_sensitivity"] : d.max_sensitivity,
    consented_destinations: Object.freeze([...consent])
  });
}
function remoteStorePolicyProblems(p) {
  if (p.provider === "none") return [];
  const out = [];
  if (p.url === "") out.push("url is empty");
  if (!REMOTE_NAME_RE.test(p.namespace)) out.push(`namespace ${JSON.stringify(p.namespace)} must be lower-case letters, digits and hyphens`);
  if (!REMOTE_NAME_RE.test(p.repo_id)) out.push(`repo_id ${JSON.stringify(p.repo_id)} must be lower-case letters, digits and hyphens`);
  if (p.retention_seconds * 1e3 < RETENTION_DEADLINE_RATIO * p.query_deadline_ms) {
    out.push(`retention_seconds (${p.retention_seconds}) must be at least ${RETENTION_DEADLINE_RATIO} times query_deadline_ms (${p.query_deadline_ms} ms)`);
  }
  return out;
}
var RETENTION_DEADLINE_RATIO, DEFAULT_REMOTE_STORE_POLICY, PROVIDERS, SENSITIVITIES, REMOTE_NAME_RE, str, posInt;
var init_remote_store_policy = __esm({
  "src/domains/config/remote-store-policy.ts"() {
    init_state();
    init_config_defaults();
    RETENTION_DEADLINE_RATIO = 10;
    DEFAULT_REMOTE_STORE_POLICY = Object.freeze({
      ...DEFAULTS.remote_store,
      consented_destinations: Object.freeze([...DEFAULTS.remote_store.consented_destinations])
    });
    PROVIDERS = ["none", "pgvector", "qdrant"];
    SENSITIVITIES = ["public", "internal", "confidential", "restricted"];
    REMOTE_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,62})$/;
    str = (v) => typeof v === "string";
    posInt = (v) => typeof v === "number" && Number.isInteger(v) && v > 0;
  }
});

// src/domains/config/index.ts
var init_config2 = __esm({
  "src/domains/config/index.ts"() {
    init_host_id_namespace();
    init_adapter_fallback_ladders();
    init_host_profiles_validate();
    init_host_registry();
    init_host_registry_schema();
    init_host_adapter_contract();
    init_provider_detect();
    init_session_context();
    init_model_discovery_contract();
    init_native_config_parser();
    init_config_defaults();
    init_policy_keys();
    init_policy_resolver();
    init_session_binding();
    init_config_validation();
    init_settings_resolver();
    init_workspace_mode();
    init_tier_model();
    init_catalog_cache();
    init_compatibility_catalog();
    init_compatibility_usage();
    init_confirmation_arbiter();
    init_independence_predicates();
    init_independence_record();
    init_inspection_persist();
    init_inspection_record();
    init_model_catalog();
    init_model_inspect();
    init_model_policy();
    init_model_resolver();
    init_policy_migration();
    init_purpose_provenance();
    init_resolver_mode();
    init_rank();
    init_role_model_schema();
    init_routing_rollout();
    init_role_resolver();
    init_router();
    init_tiebreak();
    init_tier_defaults();
    init_compose_prompt();
    init_team_prompt();
    init_adapter_fallback_ladders();
    init_host_adapter_contract();
    init_host_capabilities_schema();
    init_host_id_namespace();
    init_host_open_preflight();
    init_host_profiles_validate();
    init_host_registry_schema();
    init_host_registry();
    init_init_scaffold_manifest();
    init_models_command();
    init_settings_reader();
    init_tool_host_gate();
    init_lifetime_policy();
    init_embeddings_policy();
    init_knowledge_policy();
    init_runtime_policy();
    init_remote_store_policy();
  }
});

// scripts/lib/settings-resolver.ts
var init_settings_resolver2 = __esm({
  "scripts/lib/settings-resolver.ts"() {
    init_config2();
  }
});

// scripts/lib/shared/safe-object.ts
var init_safe_object2 = __esm({
  "scripts/lib/shared/safe-object.ts"() {
    init_security();
  }
});

// scripts/lib/host-registry-schema.ts
var init_host_registry_schema2 = __esm({
  "scripts/lib/host-registry-schema.ts"() {
    init_config2();
  }
});

// scripts/lib/host-id-namespace.ts
var init_host_id_namespace2 = __esm({
  "scripts/lib/host-id-namespace.ts"() {
    init_config2();
  }
});

// scripts/lib/host-profiles-validate.ts
var init_host_profiles_validate2 = __esm({
  "scripts/lib/host-profiles-validate.ts"() {
    init_config2();
  }
});

// scripts/lib/shared/config-defaults.ts
var init_config_defaults2 = __esm({
  "scripts/lib/shared/config-defaults.ts"() {
    init_config_defaults();
  }
});

// scripts/lib/state/storage.ts
var init_storage = __esm({
  "scripts/lib/state/storage.ts"() {
    init_state();
  }
});

// scripts/lib/guild-root.ts
var init_guild_root2 = __esm({
  "scripts/lib/guild-root.ts"() {
    init_guild_root();
  }
});

// scripts/lib/state/ensure-storage-layout.ts
function markerPath(root) {
  return path27.join(root, ".guild", "storage-layout.json");
}
function detect2(cwd = process.cwd()) {
  const root = resolveGuildRoot(cwd);
  const marker = markerPath(root);
  if (!fs21.existsSync(path27.join(root, ".guild"))) {
    return { state: "absent", version: null, root, marker };
  }
  let version = null;
  try {
    const parsed = JSON.parse(fs21.readFileSync(marker, "utf8"));
    if (typeof parsed.storage_layout_version === "number") version = parsed.storage_layout_version;
  } catch {
    version = null;
  }
  if (version === null) return { state: "unmarked", version, root, marker };
  if (version === CURRENT_LAYOUT_VERSION) return { state: "current", version, root, marker };
  return { state: version > CURRENT_LAYOUT_VERSION ? "future" : "stale", version, root, marker };
}
function upgradeChain() {
  if (upgradeChunk === null) {
    const candidates = [
      path27.join(__dirname, "upgrade-chain.js"),
      path27.join(__dirname, "lib", "state", "upgrade-chain"),
      path27.join(__dirname, "upgrade-chain")
    ];
    const spec = candidates.find((c) => fs21.existsSync(c) || fs21.existsSync(`${c}.ts`)) ?? candidates[2];
    upgradeChunk = require(spec);
  }
  return upgradeChunk;
}
function ensureStorageLayout(cwd = process.cwd(), opts = {}) {
  const status = detect2(cwd);
  if (status.state === "current" && opts.recheck !== true) return status;
  if (status.state === "future") {
    throw new Error(
      `guild: .guild/ is layout ${status.version}, this build understands ${CURRENT_LAYOUT_VERSION}. Upgrade Guild; a newer layout is never down-migrated (${status.marker}). Every member of a team must run a plugin that understands layout ${status.version} before it is committed.`
    );
  }
  if (status.state === "absent" || opts.detectOnly === true) return status;
  const chain = upgradeChain();
  const result = chain.runLayoutUpgrade({
    root: status.root,
    fromVersion: status.version,
    toVersion: CURRENT_LAYOUT_VERSION,
    dryRun: opts.dryRun === true,
    fresh: opts.recheck === true,
    confirmed: opts.confirm ?? []
  });
  const after = detect2(cwd);
  return { ...after, upgrade: result };
}
function isProcessEntry() {
  const entry = process.argv[1];
  if (typeof entry !== "string" || entry === "") return false;
  return /(^|[\\/])ensure-storage-layout(\.[cm]?[jt]s)?$/.test(entry);
}
var fs21, path27, CURRENT_LAYOUT_VERSION, upgradeChunk;
var init_ensure_storage_layout = __esm({
  "scripts/lib/state/ensure-storage-layout.ts"() {
    fs21 = __toESM(require("node:fs"));
    path27 = __toESM(require("node:path"));
    init_guild_root2();
    CURRENT_LAYOUT_VERSION = 3;
    upgradeChunk = null;
    if (isProcessEntry()) {
      const cwdArg = process.argv.find((a) => a.startsWith("--cwd="));
      const cwd = cwdArg ? cwdArg.slice("--cwd=".length) : process.cwd();
      try {
        const status = ensureStorageLayout(cwd, {
          dryRun: process.argv.includes("--dry-run"),
          detectOnly: process.argv.includes("--detect-only")
        });
        if (process.argv.includes("--print")) {
          process.stdout.write(JSON.stringify(status) + "\n");
        } else if (status.upgrade && status.upgrade.state !== "committed") {
          process.stderr.write(`${status.upgrade.report}
`);
        }
        process.exit(0);
      } catch (e) {
        process.stderr.write(`${e.message}
`);
        process.exit(1);
      }
    }
  }
});

// scripts/lib/core/config-cli.ts
var config_cli_exports = {};
__export(config_cli_exports, {
  DEFAULTS: () => DEFAULTS3,
  HELP: () => HELP,
  __main: () => main,
  coerceCapabilityBlock: () => coerceCapabilityBlock,
  resolveTierModel: () => resolveTierModel,
  scaffold: () => scaffold,
  validateCapability: () => validateCapability,
  validateCrossHostBlock: () => validateCrossHostBlock,
  validateDefaults: () => validateDefaults,
  validateHostProfiles: () => validateHostProfiles,
  validateMcp: () => validateMcp,
  validateModels: () => validateModels,
  validateRoles: () => validateRoles,
  validateSecretsPolicy: () => validateSecretsPolicy,
  validateSecurity: () => validateSecurity
});
function normalizeDispatchHostId2(value) {
  const normalized = normalizeHostId(value);
  return normalized && DISPATCH_HOST_IDS2.has(normalized) ? normalized : null;
}
function parseAutoApprove(v) {
  if (v === "" || v === "all") return v === "all" ? ["all"] : ["all"];
  return v.split(",").map((s) => s.trim()).filter((s) => VALID_PHASES.has(s));
}
function parseArgs3(argv) {
  const flags = {};
  let cwd;
  let mode = "resolve";
  let selfBuild = false;
  let modelTier;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cwd" && argv[i + 1]) cwd = argv[++i];
    else if (arg === "--scaffold") mode = "scaffold";
    else if (arg === "--validate") mode = "validate";
    else if (arg === "--self-build") selfBuild = true;
    else if (arg.startsWith("--rigor=")) {
      const v = arg.slice("--rigor=".length);
      if (VALID_RIGOR2.has(v)) flags.rigor = v;
    } else if (arg.startsWith("--review=")) {
      const v = arg.slice("--review=".length);
      if (VALID_REVIEW2.has(v)) flags.review = v;
    } else if (arg.startsWith("--host=")) {
      const v = arg.slice("--host=".length);
      if (v === "auto") flags.host = "auto";
      else {
        const normalized = normalizeDispatchHostId2(v);
        if (normalized) flags.host = normalized;
      }
    } else if (arg === "--auto-approve") {
      flags.auto_approve = ["all"];
    } else if (arg.startsWith("--auto-approve=")) {
      flags.auto_approve = parseAutoApprove(arg.slice("--auto-approve=".length));
    } else if (arg.startsWith("--agent-mode=")) {
      const v = arg.slice("--agent-mode=".length);
      if (VALID_AGENT_MODE2.has(v)) flags.agent_mode = v;
    } else if (arg.startsWith("--model-tier=")) {
      const v = arg.slice("--model-tier=".length);
      if (VALID_MODEL_TIER.has(v)) modelTier = v;
    } else if (arg.startsWith("--loops=")) {
      flags.loops = arg.slice("--loops=".length);
    } else if (arg.startsWith("--loop-cap=")) {
      const n = parseInt(arg.slice("--loop-cap=".length), 10);
      if (!isNaN(n)) flags.loop_cap = Math.min(256, Math.max(1, n));
    } else if (arg.startsWith("--codex-cap=")) {
      const n = parseInt(arg.slice("--codex-cap=".length), 10);
      if (!isNaN(n)) flags.codex_cap = Math.min(10, Math.max(1, n));
    } else if (arg === "--statusline") {
      flags.statusline = true;
    }
  }
  return { cwd, mode, selfBuild, modelTier, flags };
}
function collectKeyPaths2(obj, prefix = "") {
  const paths = /* @__PURE__ */ new Set();
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    paths.add(full);
    if (isPlainObject5(v)) {
      for (const sub of collectKeyPaths2(v, full)) {
        paths.add(sub);
      }
    }
  }
  return paths;
}
function validateLocalKeys(localObj, baseObj) {
  const basePaths = collectKeyPaths2(baseObj);
  for (const key of Object.keys(localObj)) {
    if (key.startsWith("_")) continue;
    if (!basePaths.has(key)) {
      throw new Error(
        `share-dot-guild: settings.local.json key '${key}' not in settings.json schema \u2014 refusing to silently extend. Declare it in settings.json first (with the team default) or remove it from settings.local.json.`
      );
    }
  }
}
function deepMergeLocal(base, local) {
  const result = Object.assign(/* @__PURE__ */ Object.create(null), base);
  for (const [k, v] of Object.entries(local)) {
    if (PROTO_POISON_KEYS.has(k)) continue;
    if (Array.isArray(v)) {
      result[k] = v;
    } else if (isPlainObject5(v) && isPlainObject5(result[k])) {
      result[k] = deepMergeLocal(
        result[k],
        v
      );
    } else {
      result[k] = v;
    }
  }
  return result;
}
function loadLocalOverride(cwd, fileConfig, selfBuild) {
  const localPath = path28.join(durableGuildDir(cwd), "settings.local.json");
  if (!fs22.existsSync(localPath)) return fileConfig;
  let localParsed;
  try {
    localParsed = JSON.parse(fs22.readFileSync(localPath, "utf8"));
  } catch (e) {
    process.stderr.write(
      `[read-guild-config] WARN: could not parse .guild/settings.local.json (${e.message}) \u2014 local overrides ignored.
`
    );
    return fileConfig;
  }
  const schemaBase = DEFAULTS3;
  validateLocalKeys(localParsed, schemaBase);
  const base = {
    ...DEFAULTS3,
    ...fileConfig
  };
  const merged = deepMergeLocal(base, localParsed);
  process.stderr.write(
    `[read-guild-config] INFO: .guild/settings.local.json loaded \u2014 ${Object.keys(localParsed).length} override key(s): [${Object.keys(localParsed).join(", ")}]
`
  );
  return merged;
}
function isPlainObject5(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function validateModels(m) {
  const rejects = [];
  for (const k of Object.keys(m)) {
    if (!VALID_MODELS_KEYS.has(k)) {
      rejects.push(`unknown models key "${k}" (closed key set \u2014 check spelling against ADR \xA710)`);
    }
  }
  if (isPlainObject5(m["tiers"])) {
    const rt = m["tiers"];
    const VALID_TIER_KEYS = /* @__PURE__ */ new Set(["cheap", "mid", "powerful"]);
    const VALID_TIER_SPEC_KEYS = /* @__PURE__ */ new Set(["model", "effort", "reasoning", "thinking", "verbosity"]);
    for (const tk of Object.keys(rt)) {
      if (!VALID_TIER_KEYS.has(tk)) {
        rejects.push(`unknown models.tiers key "${tk}" (valid: cheap|mid|powerful)`);
        continue;
      }
      if (!isPlainObject5(rt[tk])) continue;
      const hostMap = rt[tk];
      const seenCanonicalHosts = /* @__PURE__ */ new Map();
      for (const [hk, hv] of Object.entries(hostMap)) {
        const canonicalHostId = normalizeHostId(hk);
        if (!canonicalHostId) {
          rejects.push(
            `unknown models.tiers.${tk} host key "${hk}" (closed key set \u2014 valid: ${[...VALID_TIER_HOST_KEYS2].join(", ")})`
          );
          continue;
        }
        const previousHostKey = seenCanonicalHosts.get(canonicalHostId);
        if (previousHostKey && previousHostKey !== hk) {
          rejects.push(
            `duplicate models.tiers.${tk} host keys "${previousHostKey}" and "${hk}" both normalize to "${canonicalHostId}"`
          );
          continue;
        }
        seenCanonicalHosts.set(canonicalHostId, hk);
        if (hv === null || typeof hv === "string") continue;
        if (isPlainObject5(hv)) {
          const spec = hv;
          for (const sk of Object.keys(spec)) {
            if (!VALID_TIER_SPEC_KEYS.has(sk)) {
              rejects.push(
                `unknown models.tiers.${tk}.${hk} key "${sk}" (object form is a closed key set \u2014 only model, effort, reasoning, thinking, verbosity)`
              );
            }
          }
          if (typeof spec["model"] !== "string" || !spec["model"].trim()) {
            rejects.push(
              `models.tiers.${tk}.${hk}.model is required and must be a non-empty string in the object form`
            );
          }
          if (spec["effort"] !== void 0 && typeof spec["effort"] !== "string") {
            rejects.push(`models.tiers.${tk}.${hk}.effort must be a string (got ${JSON.stringify(spec["effort"])})`);
          }
          if (spec["reasoning"] !== void 0 && typeof spec["reasoning"] !== "string") {
            rejects.push(`models.tiers.${tk}.${hk}.reasoning must be a string (got ${JSON.stringify(spec["reasoning"])})`);
          }
          if (spec["thinking"] !== void 0 && typeof spec["thinking"] !== "string") {
            rejects.push(`models.tiers.${tk}.${hk}.thinking must be a string (got ${JSON.stringify(spec["thinking"])})`);
          }
          if (spec["verbosity"] !== void 0 && typeof spec["verbosity"] !== "string") {
            rejects.push(`models.tiers.${tk}.${hk}.verbosity must be a string (got ${JSON.stringify(spec["verbosity"])})`);
          }
        } else {
          rejects.push(
            `models.tiers.${tk}.${hk} must be a string, null, or {model, effort?, reasoning?, thinking?, verbosity?} (got ${JSON.stringify(hv)})`
          );
        }
      }
    }
  }
  if (isPlainObject5(m["thresholds"])) {
    const t = m["thresholds"];
    for (const tk of Object.keys(t)) {
      if (tk !== "mid" && tk !== "powerful") {
        rejects.push(`unknown models.thresholds key "${tk}" \u2014 only mid and powerful are valid`);
      }
    }
  }
  if (isPlainObject5(m["cacheTTL"])) {
    const ttl = m["cacheTTL"];
    for (const ck of Object.keys(ttl)) {
      if (ck !== "coordinator" && ck !== "leaf") {
        rejects.push(`unknown models.cacheTTL key "${ck}" \u2014 only coordinator and leaf are valid`);
      }
    }
    if (ttl["coordinator"] !== void 0 && !VALID_CACHE_TTL2.has(ttl["coordinator"])) {
      rejects.push(`models.cacheTTL.coordinator "${ttl["coordinator"]}" is invalid \u2014 valid: 1h|5m|off`);
    }
    if (ttl["leaf"] !== void 0 && !VALID_CACHE_TTL2.has(ttl["leaf"])) {
      rejects.push(`models.cacheTTL.leaf "${ttl["leaf"]}" is invalid \u2014 valid: 1h|5m|off`);
    }
  }
  if (m["importanceGate"] !== void 0) {
    const ig = m["importanceGate"];
    if (typeof ig !== "number" || ig < 1 || ig > 5 || !Number.isInteger(ig)) {
      rejects.push(`models.importanceGate must be an integer 1\u20135 (got ${JSON.stringify(ig)})`);
    }
  }
  if (m["compositeRecall"] !== void 0 && typeof m["compositeRecall"] !== "boolean") {
    rejects.push(`models.compositeRecall must be a boolean (got ${JSON.stringify(m["compositeRecall"])})`);
  }
  if (m["importanceAtIngest"] !== void 0 && typeof m["importanceAtIngest"] !== "boolean") {
    rejects.push(`models.importanceAtIngest must be a boolean (got ${JSON.stringify(m["importanceAtIngest"])})`);
  }
  if (m["advisorRounds"] !== void 0) {
    const ar = m["advisorRounds"];
    if (typeof ar !== "number" || ar < 1 || !Number.isInteger(ar)) {
      rejects.push(`models.advisorRounds must be an integer > 0 (got ${JSON.stringify(ar)})`);
    }
  }
  if (m["recallScoreThreshold"] !== void 0) {
    const rs = m["recallScoreThreshold"];
    if (typeof rs !== "number" || rs < 0 || rs > 1) {
      rejects.push(`models.recallScoreThreshold must be a float 0\u20131 (got ${JSON.stringify(rs)})`);
    }
  }
  if (m["ingestSimilarityGate"] !== void 0) {
    const ig = m["ingestSimilarityGate"];
    if (typeof ig !== "number" || ig < 0 || ig > 1) {
      rejects.push(`models.ingestSimilarityGate must be a float 0\u20131 (got ${JSON.stringify(ig)})`);
    }
  }
  return rejects;
}
function validateSecurity(s) {
  const rejects = [];
  for (const k of Object.keys(s)) {
    if (!VALID_SECURITY_KEYS.has(k)) {
      rejects.push(`unknown security key "${k}" (closed key set \u2014 only bypass_permissions_policy is valid)`);
    }
  }
  if (s["bypass_permissions_policy"] !== void 0) {
    const v = s["bypass_permissions_policy"];
    if (v !== "deny" && v !== "audit" && v !== "allow") {
      rejects.push(`security.bypass_permissions_policy "${v}" is invalid \u2014 valid: deny|audit|allow`);
    }
  }
  return rejects;
}
function validateSecretsPolicy(sp) {
  const rejects = [];
  for (const k of Object.keys(sp)) {
    if (!VALID_SECRETS_POLICY_KEYS.has(k)) {
      rejects.push(`unknown secrets_policy key "${k}" (closed key set \u2014 check v2-security-and-untrusted-content ADR)`);
    }
  }
  if (sp["fail_mode_durable"] !== void 0 && sp["fail_mode_durable"] !== "closed" && sp["fail_mode_durable"] !== "open") {
    rejects.push(`secrets_policy.fail_mode_durable "${sp["fail_mode_durable"]}" is invalid \u2014 valid: closed|open`);
  }
  if (sp["fail_mode_telemetry"] !== void 0 && sp["fail_mode_telemetry"] !== "open" && sp["fail_mode_telemetry"] !== "closed") {
    rejects.push(`secrets_policy.fail_mode_telemetry "${sp["fail_mode_telemetry"]}" is invalid \u2014 valid: open|closed`);
  }
  if (sp["env_allowlist"] !== void 0 && !Array.isArray(sp["env_allowlist"])) {
    rejects.push(`secrets_policy.env_allowlist must be an array of strings`);
  }
  if (sp["redaction_patterns"] !== void 0 && !Array.isArray(sp["redaction_patterns"])) {
    rejects.push(`secrets_policy.redaction_patterns must be an array of regex strings`);
  }
  return rejects;
}
function validateMcp(m) {
  const rejects = [];
  for (const k of Object.keys(m)) {
    if (!VALID_MCP_KEYS.has(k)) {
      rejects.push(`unknown mcp key "${k}" (closed key set \u2014 valid: tool_description_hashes, stdio_available, http_available, bridge_package)`);
    }
  }
  if (m["tool_description_hashes"] !== void 0 && !isPlainObject5(m["tool_description_hashes"])) {
    rejects.push(`mcp.tool_description_hashes must be an object (tool-name \u2192 SHA-256 hash)`);
  }
  if (m["stdio_available"] !== void 0 && typeof m["stdio_available"] !== "boolean") {
    rejects.push(`mcp.stdio_available must be a boolean (got ${JSON.stringify(m["stdio_available"])})`);
  }
  if (m["http_available"] !== void 0 && typeof m["http_available"] !== "boolean") {
    rejects.push(`mcp.http_available must be a boolean (got ${JSON.stringify(m["http_available"])})`);
  }
  if (m["bridge_package"] !== void 0 && m["bridge_package"] !== null && typeof m["bridge_package"] !== "string") {
    rejects.push(`mcp.bridge_package must be a string or null (got ${JSON.stringify(m["bridge_package"])})`);
  }
  return rejects;
}
function validateCapability(c) {
  const rejects = [];
  for (const k of Object.keys(c)) {
    if (!VALID_CAPABILITY_KEYS2.has(k)) {
      rejects.push(
        `unknown capability key "${k}" (closed key set \u2014 valid: resolver_mode, suggestion_budget, starter_roles, auto_create_policy)`
      );
    }
  }
  const mode = c["resolver_mode"];
  if (mode !== void 0 && !CAPABILITY_RESOLVER_MODES.includes(mode)) {
    rejects.push(
      `capability.resolver_mode must be one of ${CAPABILITY_RESOLVER_MODES.join("|")} (got ${JSON.stringify(mode)})`
    );
  }
  const policy = c["auto_create_policy"];
  if (policy !== void 0 && !CAPABILITY_AUTO_CREATE_POLICIES.includes(policy)) {
    rejects.push(
      `capability.auto_create_policy must be one of ${CAPABILITY_AUTO_CREATE_POLICIES.join("|")} (got ${JSON.stringify(policy)})`
    );
  }
  const budget = c["suggestion_budget"];
  if (budget !== void 0) {
    if (typeof budget !== "number" || !Number.isInteger(budget) || budget < CAPABILITY_SUGGESTION_BUDGET_MIN || budget > CAPABILITY_SUGGESTION_BUDGET_MAX) {
      rejects.push(
        `capability.suggestion_budget must be an integer in [${CAPABILITY_SUGGESTION_BUDGET_MIN}, ${CAPABILITY_SUGGESTION_BUDGET_MAX}] (got ${JSON.stringify(budget)})`
      );
    }
  }
  const roles = c["starter_roles"];
  if (roles !== void 0) {
    if (!Array.isArray(roles)) {
      rejects.push(`capability.starter_roles must be an array of role slugs (got ${JSON.stringify(roles)})`);
    } else {
      const seen = /* @__PURE__ */ new Set();
      for (const e of roles) {
        if (!isCanonicalRoleSlug(e)) {
          rejects.push(
            `capability.starter_roles entry ${JSON.stringify(e)} is not a canonical role slug (lower-case, <= ${CAPABILITY_ROLE_SLUG_MAX_LEN} chars, [a-z0-9._-], no whitespace or control characters)`
          );
          continue;
        }
        const key = roleSlugDedupKey(e);
        if (seen.has(key)) {
          rejects.push(`capability.starter_roles contains duplicate entry ${JSON.stringify(e)}`);
          continue;
        }
        seen.add(key);
      }
    }
  }
  return rejects;
}
function coerceCapabilityBlock(raw) {
  const base = DEFAULTS3.capability;
  const out = { ...base, starter_roles: [...base.starter_roles] };
  const mode = raw["resolver_mode"];
  if (CAPABILITY_RESOLVER_MODES.includes(mode)) {
    out.resolver_mode = mode;
  }
  const policy = raw["auto_create_policy"];
  if (CAPABILITY_AUTO_CREATE_POLICIES.includes(policy)) {
    out.auto_create_policy = policy;
  }
  const b = raw["suggestion_budget"];
  if (typeof b === "number" && Number.isFinite(b)) {
    out.suggestion_budget = Math.min(
      CAPABILITY_SUGGESTION_BUDGET_MAX,
      Math.max(CAPABILITY_SUGGESTION_BUDGET_MIN, Math.trunc(b))
    );
  }
  const r = raw["starter_roles"];
  if (Array.isArray(r)) {
    const seen = /* @__PURE__ */ new Set();
    const roles = [];
    for (const entry of r) {
      if (!isCanonicalRoleSlug(entry)) continue;
      const key = roleSlugDedupKey(entry);
      if (seen.has(key)) continue;
      seen.add(key);
      roles.push(entry);
    }
    out.starter_roles = roles;
  }
  return out;
}
function validateRoles(r) {
  const rejects = [];
  for (const k of Object.keys(r)) {
    if (!VALID_ROLES_KEYS.has(k)) {
      rejects.push(`unknown roles key "${k}" (closed key set \u2014 only host, advisory, adversarial)`);
      continue;
    }
    const v = r[k];
    if (v !== null && !(typeof v === "string" && normalizeHostId(v) !== null)) {
      rejects.push(
        `roles.${k} must be null or a known registry host_id (${[...KNOWN_HOST_IDS3].join("|")}); got ${JSON.stringify(v)}`
      );
    }
  }
  return rejects;
}
function validateCrossHostBlock(ch) {
  const rejects = [];
  const ALLOWED_CH = /* @__PURE__ */ new Set(["enabled", "hosts", "fallback_to_claude"]);
  for (const k of Object.keys(ch)) {
    if (!ALLOWED_CH.has(k)) {
      rejects.push(`unknown defaults.cross_host key "${k}" (closed key set \u2014 valid: enabled, hosts, fallback_to_claude)`);
    }
  }
  if (ch["enabled"] !== void 0 && typeof ch["enabled"] !== "boolean") {
    rejects.push(`defaults.cross_host.enabled must be a boolean (got ${JSON.stringify(ch["enabled"])})`);
  }
  if (ch["fallback_to_claude"] !== void 0 && typeof ch["fallback_to_claude"] !== "boolean") {
    rejects.push(`defaults.cross_host.fallback_to_claude must be a boolean (got ${JSON.stringify(ch["fallback_to_claude"])})`);
  }
  if (ch["hosts"] !== void 0) {
    if (!isPlainObject5(ch["hosts"])) {
      rejects.push(`defaults.cross_host.hosts must be an object { host_id: { address, port?, user? } }`);
    } else {
      const hosts = ch["hosts"];
      const ALLOWED_ENTRY = /* @__PURE__ */ new Set(["address", "port", "user", "login_shell"]);
      for (const [hostId, entry] of Object.entries(hosts)) {
        if (!isPlainObject5(entry)) {
          rejects.push(`defaults.cross_host.hosts["${hostId}"] must be an object { address, port?, user? }`);
          continue;
        }
        const e = entry;
        for (const ek of Object.keys(e)) {
          if (!ALLOWED_ENTRY.has(ek)) {
            rejects.push(
              `unknown defaults.cross_host.hosts["${hostId}"] key "${ek}" (closed key set \u2014 valid: address, port, user; no secrets stored here)`
            );
          }
        }
        if (!e["address"] || typeof e["address"] !== "string") {
          rejects.push(
            `defaults.cross_host.hosts["${hostId}"].address is required and must be a string`
          );
        }
        if (e["port"] !== void 0) {
          const p = e["port"];
          if (typeof p !== "number" || !Number.isInteger(p) || p < 1 || p > 65535) {
            rejects.push(
              `defaults.cross_host.hosts["${hostId}"].port must be an integer 1\u201365535 (got ${JSON.stringify(p)})`
            );
          }
        }
        if (e["user"] !== void 0 && typeof e["user"] !== "string") {
          rejects.push(
            `defaults.cross_host.hosts["${hostId}"].user must be a string (got ${JSON.stringify(e["user"])})`
          );
        }
        if (e["login_shell"] !== void 0 && typeof e["login_shell"] !== "string") {
          rejects.push(
            `defaults.cross_host.hosts["${hostId}"].login_shell must be a string (got ${JSON.stringify(e["login_shell"])})`
          );
        }
      }
    }
  }
  return rejects;
}
function validateDefaults(d, selfBuild) {
  const rejects = [];
  for (const k of Object.keys(d)) {
    if (!DEFAULTS_ALLOWED_KEYS2.has(k)) rejects.push(`unknown defaults key "${k}" (closed key set \u2014 a typo must surface)`);
  }
  if (d["adversarial"] === "off" && selfBuild)
    rejects.push(`defaults.adversarial: off is REJECTED for Guild self-build`);
  if (isPlainObject5(d["wiki"])) {
    const autopromote = d["wiki"]["autopromote"];
    if (autopromote !== void 0 && typeof autopromote !== "boolean")
      rejects.push(`defaults.wiki.autopromote must be true or false (got ${JSON.stringify(autopromote)})`);
  }
  if (isPlainObject5(d["quality"])) {
    const q = d["quality"]["budget"];
    if (isPlainObject5(q)) {
      for (const bk of Object.keys(q)) {
        if (bk !== "per_class_minutes" && bk !== "total_minutes")
          rejects.push(`unknown defaults.quality.budget key "${bk}"`);
      }
    }
  }
  if (isPlainObject5(d["cross_host"])) {
    rejects.push(...validateCrossHostBlock(d["cross_host"]));
  }
  if (isPlainObject5(d["retry"])) {
    const retry = d["retry"];
    const VALID_RETRY_KEYS = /* @__PURE__ */ new Set(["max_attempts", "backoff"]);
    for (const rk of Object.keys(retry)) {
      if (!VALID_RETRY_KEYS.has(rk)) rejects.push(`unknown defaults.retry key "${rk}" (valid: max_attempts, backoff)`);
    }
    if (retry["max_attempts"] !== void 0) {
      const v = retry["max_attempts"];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
        rejects.push(`defaults.retry.max_attempts must be an integer \u2265 1 (got ${JSON.stringify(v)})`);
    }
    if (retry["backoff"] !== void 0) {
      const v = retry["backoff"];
      if (v !== "immediate" && v !== "linear" && v !== "exponential")
        rejects.push(`defaults.retry.backoff must be "immediate"|"linear"|"exponential" (got ${JSON.stringify(v)})`);
    }
  }
  if (isPlainObject5(d["resume"])) {
    const res = d["resume"];
    const VALID_RESUME_KEYS = /* @__PURE__ */ new Set(["enabled"]);
    for (const rk of Object.keys(res)) {
      if (!VALID_RESUME_KEYS.has(rk)) rejects.push(`unknown defaults.resume key "${rk}" (valid: enabled)`);
    }
    if (res["enabled"] !== void 0 && typeof res["enabled"] !== "boolean")
      rejects.push(`defaults.resume.enabled must be a boolean (got ${JSON.stringify(res["enabled"])})`);
  }
  if (d["heartbeat_timeout_ms"] !== void 0) {
    const v = d["heartbeat_timeout_ms"];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
      rejects.push(`defaults.heartbeat_timeout_ms must be a positive integer (ms) (got ${JSON.stringify(v)})`);
  }
  if (d["update"] !== void 0) {
    const v = d["update"];
    if (typeof v !== "object" || v === null || Array.isArray(v)) {
      rejects.push(`defaults.update must be an object { mode, cadence_hours } (got ${JSON.stringify(v)})`);
    } else {
      const u = v;
      if (u["mode"] !== void 0 && u["mode"] !== "auto" && u["mode"] !== "notify" && u["mode"] !== "off")
        rejects.push(`defaults.update.mode must be "auto" | "notify" | "off" (got ${JSON.stringify(u["mode"])})`);
      if (u["cadence_hours"] !== void 0 && (typeof u["cadence_hours"] !== "number" || u["cadence_hours"] <= 0))
        rejects.push(`defaults.update.cadence_hours must be a positive number of hours (got ${JSON.stringify(u["cadence_hours"])})`);
      for (const k of Object.keys(u)) {
        if (k !== "mode" && k !== "cadence_hours")
          rejects.push(`defaults.update.${k} is not a recognized key (closed shape: mode, cadence_hours)`);
      }
    }
  }
  if (d["capability_manifest_ttl_s"] !== void 0) {
    const v = d["capability_manifest_ttl_s"];
    if (typeof v !== "number" || v <= 0)
      rejects.push(`defaults.capability_manifest_ttl_s must be a positive number (seconds) (got ${JSON.stringify(v)})`);
  }
  if (d["allowed_tools"] !== void 0 && !Array.isArray(d["allowed_tools"]))
    rejects.push(`defaults.allowed_tools must be an array of strings`);
  if (d["lean_lead"] !== void 0 && !isPlainObject5(d["lean_lead"])) {
    rejects.push(`defaults.lean_lead must be an object { enabled?, hands_on_edit_threshold? } (got ${JSON.stringify(d["lean_lead"])})`);
  } else if (isPlainObject5(d["lean_lead"])) {
    const ll = d["lean_lead"];
    const VALID_LEAN_LEAD_KEYS = /* @__PURE__ */ new Set(["enabled", "hands_on_edit_threshold"]);
    for (const k of Object.keys(ll)) {
      if (!VALID_LEAN_LEAD_KEYS.has(k)) rejects.push(`unknown defaults.lean_lead key "${k}" (valid: enabled, hands_on_edit_threshold)`);
    }
    if (ll["enabled"] !== void 0 && typeof ll["enabled"] !== "boolean")
      rejects.push(`defaults.lean_lead.enabled must be a boolean (got ${JSON.stringify(ll["enabled"])})`);
    if (ll["hands_on_edit_threshold"] !== void 0) {
      const v = ll["hands_on_edit_threshold"];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
        rejects.push(`defaults.lean_lead.hands_on_edit_threshold must be a positive integer (got ${JSON.stringify(v)})`);
    }
  }
  if (d["lifecycle_gate"] !== void 0 && !isPlainObject5(d["lifecycle_gate"])) {
    rejects.push(`defaults.lifecycle_gate must be an object { enabled?, adhoc_activity_threshold? } (got ${JSON.stringify(d["lifecycle_gate"])})`);
  } else if (isPlainObject5(d["lifecycle_gate"])) {
    const lg = d["lifecycle_gate"];
    const VALID_LIFECYCLE_GATE_KEYS = /* @__PURE__ */ new Set(["enabled", "adhoc_activity_threshold"]);
    for (const k of Object.keys(lg)) {
      if (!VALID_LIFECYCLE_GATE_KEYS.has(k)) rejects.push(`unknown defaults.lifecycle_gate key "${k}" (valid: enabled, adhoc_activity_threshold)`);
    }
    if (lg["enabled"] !== void 0 && typeof lg["enabled"] !== "boolean")
      rejects.push(`defaults.lifecycle_gate.enabled must be a boolean (got ${JSON.stringify(lg["enabled"])})`);
    if (lg["adhoc_activity_threshold"] !== void 0) {
      const v = lg["adhoc_activity_threshold"];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
        rejects.push(`defaults.lifecycle_gate.adhoc_activity_threshold must be a positive integer (got ${JSON.stringify(v)})`);
    }
  }
  if (d["dispatch"] !== void 0 && !isPlainObject5(d["dispatch"])) {
    rejects.push(`defaults.dispatch must be an object { block_unmarked_lanes? } (got ${JSON.stringify(d["dispatch"])})`);
  } else if (isPlainObject5(d["dispatch"])) {
    const dp = d["dispatch"];
    const VALID_DISPATCH_KEYS = /* @__PURE__ */ new Set(["block_unmarked_lanes"]);
    for (const k of Object.keys(dp)) {
      if (!VALID_DISPATCH_KEYS.has(k)) rejects.push(`unknown defaults.dispatch key "${k}" (valid: block_unmarked_lanes)`);
    }
    if (dp["block_unmarked_lanes"] !== void 0 && typeof dp["block_unmarked_lanes"] !== "boolean")
      rejects.push(`defaults.dispatch.block_unmarked_lanes must be a boolean (got ${JSON.stringify(dp["block_unmarked_lanes"])})`);
  }
  if (isPlainObject5(d["index"])) {
    const idx = d["index"];
    for (const ik of Object.keys(idx)) {
      if (!VALID_INDEX_KEYS.has(ik)) {
        rejects.push(`unknown defaults.index key "${ik}" (closed key set \u2014 see v2-persistence-and-sqlite-index ADR D-PS-1)`);
      }
    }
    if (idx["enabled"] !== void 0 && typeof idx["enabled"] !== "boolean") {
      rejects.push(`defaults.index.enabled must be a boolean (got ${JSON.stringify(idx["enabled"])})`);
    }
    for (const numKey of ["kg_node_threshold", "links_edge_threshold", "runs_threshold", "wiki_file_threshold"]) {
      if (idx[numKey] !== void 0) {
        const v = idx[numKey];
        if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
          rejects.push(`defaults.index.${numKey} must be a positive integer (got ${JSON.stringify(v)})`);
        }
      }
    }
    if (idx["kg_size_threshold_mb"] !== void 0) {
      const v = idx["kg_size_threshold_mb"];
      if (typeof v !== "number" || v <= 0) {
        rejects.push(`defaults.index.kg_size_threshold_mb must be a positive number (got ${JSON.stringify(v)})`);
      }
    }
  }
  return rejects;
}
function loadFileConfig(cwd, selfBuild) {
  const settingsPath = path28.join(durableGuildDir(cwd), "settings.json");
  if (fs22.existsSync(settingsPath)) {
    let parsed;
    try {
      parsed = JSON.parse(fs22.readFileSync(settingsPath, "utf8"));
    } catch (e) {
      process.stderr.write(`[read-guild-config] WARN: could not parse .guild/settings.json (${e.message}) \u2014 using defaults
`);
      return { config: {}, rejects: [], source: "none" };
    }
    const rejects = [];
    const TIER1 = /* @__PURE__ */ new Set([
      "rigor",
      "auto_approve",
      "review",
      "host",
      "host_mode",
      "roles",
      "host_profiles",
      "initiative_default",
      "index",
      "record_status_runs",
      "codex_skip_enforcement",
      "agent_mode",
      "workspace",
      "models",
      "security",
      "secrets_policy",
      "mcp",
      "capability",
      // S5 (cap-loc-D04) — else a VALID block is reported
      // as an unknown top-level key by the very function
      // that then calls validateCapability on it.
      "statusline",
      // R-009: status-line pane enable (--statusline flag / settings key)
      "adversarial_review_provider",
      // R-008: cross-review provider pin
      "loops",
      "loop_cap",
      "codex_cap",
      "defaults",
      "model_policy"
      // T5 dynamic-host-model-routing: guild.model_policy.v2 (optional; §5-validated)
    ]);
    for (const k of Object.keys(parsed)) {
      if (k.startsWith("_")) continue;
      if (!TIER1.has(k)) {
        rejects.push(
          `unknown top-level key "${k}" (closed key set \u2014 check spelling; known: ${[...TIER1].join(", ")})`
        );
        process.stderr.write(`[read-guild-config] WARN: unknown top-level key "${k}" ignored
`);
      }
    }
    const out = {};
    if (VALID_RIGOR2.has(parsed["rigor"])) out.rigor = parsed["rigor"];
    if (Array.isArray(parsed["auto_approve"])) out.auto_approve = parsed["auto_approve"];
    if (VALID_REVIEW2.has(parsed["review"])) out.review = parsed["review"];
    if (parsed["host"] === "auto") out.host = "auto";
    else if (typeof parsed["host"] === "string") {
      const normalized = normalizeDispatchHostId2(parsed["host"]);
      if (normalized) out.host = normalized;
      else {
        rejects.push(
          `host "${parsed["host"]}" is invalid for the top-level dispatch selector (valid: auto or dispatch-selectable host ids ${[...DISPATCH_HOST_IDS2].join("|")})`
        );
      }
    }
    if (parsed["host_mode"] === null) {
      out.host_mode = null;
    } else if (typeof parsed["host_mode"] === "string") {
      if (HOST_MODES2.includes(parsed["host_mode"])) {
        out.host_mode = parsed["host_mode"];
      } else {
        rejects.push(
          `host_mode "${parsed["host_mode"]}" is invalid \u2014 valid: ${HOST_MODES2.join("|")} or null`
        );
      }
    } else if (parsed["host_mode"] !== void 0) {
      rejects.push(
        `host_mode must be a string (${HOST_MODES2.join("|")}) or null (got ${JSON.stringify(parsed["host_mode"])})`
      );
    }
    if (isPlainObject5(parsed["roles"])) {
      const rawRoles = parsed["roles"];
      rejects.push(...validateRoles(rawRoles));
      const mergedRoles = { ...DEFAULTS3.roles };
      for (const rk of VALID_ROLES_KEYS) {
        const v = rawRoles[rk];
        if (v === null) {
          mergedRoles[rk] = null;
        } else if (typeof v === "string") {
          const normalized = normalizeHostId(v);
          if (normalized) mergedRoles[rk] = normalized;
        }
      }
      out.roles = mergedRoles;
    }
    if (isPlainObject5(parsed["host_profiles"])) {
      const rawHp = parsed["host_profiles"];
      rejects.push(...validateHostProfiles(rawHp));
      const mergedHp = {};
      for (const [hostId, entry] of Object.entries(rawHp)) {
        const normalized = normalizeHostId(hostId);
        if (normalized && isPlainObject5(entry)) {
          mergedHp[normalized] = entry;
        }
      }
      out.host_profiles = mergedHp;
    }
    if (parsed["initiative_default"] === null || typeof parsed["initiative_default"] === "string")
      out.initiative_default = parsed["initiative_default"];
    if (parsed["index"] === "auto" || parsed["index"] === "off") out.index = parsed["index"];
    if (typeof parsed["record_status_runs"] === "boolean")
      out.record_status_runs = parsed["record_status_runs"];
    if (parsed["codex_skip_enforcement"] === "warn" || parsed["codex_skip_enforcement"] === "block")
      out.codex_skip_enforcement = parsed["codex_skip_enforcement"];
    else if (parsed["codex_skip_enforcement"] !== void 0) {
      rejects.push(
        `codex_skip_enforcement "${parsed["codex_skip_enforcement"]}" is invalid \u2014 valid: warn|block`
      );
    }
    if (parsed["model_policy"] !== void 0 && parsed["model_policy"] !== null) {
      const policyRejects = validateModelPolicy(parsed["model_policy"]);
      if (policyRejects.length > 0) {
        rejects.push(...policyRejects);
      } else {
        out.model_policy = parsed["model_policy"];
      }
    }
    if (VALID_AGENT_MODE2.has(parsed["agent_mode"]))
      out.agent_mode = parsed["agent_mode"];
    if (isPlainObject5(parsed["workspace"])) {
      const ws = parsed["workspace"];
      const wsMode = ws["mode"];
      if (wsMode === "auto" || wsMode === "on" || wsMode === "off") {
        out.workspace = { mode: wsMode };
      } else if (ws["mode"] !== void 0) {
        process.stderr.write(
          `[read-guild-config] WARN: unknown workspace.mode "${wsMode}" \u2014 valid values: auto|on|off. Using auto.
`
        );
      }
      const VALID_WS_KEYS = /* @__PURE__ */ new Set(["mode"]);
      for (const wk of Object.keys(ws)) {
        if (!VALID_WS_KEYS.has(wk)) {
          rejects.push(
            `unknown workspace key "${wk}" (closed key set \u2014 no max_depth, depth is hard-fixed at 1)`
          );
        }
      }
    }
    if (isPlainObject5(parsed["models"])) {
      const rawModels = parsed["models"];
      rejects.push(...validateModels(rawModels));
      const mergedModels = { ...DEFAULTS3.models };
      if (typeof rawModels["enabled"] === "boolean") mergedModels.enabled = rawModels["enabled"];
      if (isPlainObject5(rawModels["tiers"])) {
        const rt = rawModels["tiers"];
        mergedModels.tiers = { ...DEFAULTS3.models.tiers };
        for (const tier of ["cheap", "mid", "powerful"]) {
          if (isPlainObject5(rt[tier])) {
            const rawHostMap = rt[tier];
            const knownHosts = {};
            for (const hk of Object.keys(rawHostMap)) {
              const canonicalHostId = normalizeHostId(hk);
              if (canonicalHostId) {
                knownHosts[canonicalHostId] = rawHostMap[hk];
              }
            }
            mergedModels.tiers[tier] = { ...DEFAULTS3.models.tiers[tier], ...knownHosts };
          }
        }
      }
      if (isPlainObject5(rawModels["scoreWeights"])) {
        mergedModels.scoreWeights = { ...DEFAULTS3.models.scoreWeights, ...rawModels["scoreWeights"] };
      }
      if (isPlainObject5(rawModels["thresholds"])) {
        mergedModels.thresholds = { ...DEFAULTS3.models.thresholds, ...rawModels["thresholds"] };
      }
      if (typeof rawModels["advisorRounds"] === "number" && rawModels["advisorRounds"] >= 1) {
        mergedModels.advisorRounds = Math.floor(rawModels["advisorRounds"]);
      }
      if (Array.isArray(rawModels["escalationMarkers"])) {
        mergedModels.escalationMarkers = rawModels["escalationMarkers"];
      }
      if (typeof rawModels["recallBeforeRead"] === "boolean") mergedModels.recallBeforeRead = rawModels["recallBeforeRead"];
      if (typeof rawModels["compositeRecall"] === "boolean") mergedModels.compositeRecall = rawModels["compositeRecall"];
      if (typeof rawModels["importanceAtIngest"] === "boolean") mergedModels.importanceAtIngest = rawModels["importanceAtIngest"];
      if (typeof rawModels["recallScoreThreshold"] === "number") mergedModels.recallScoreThreshold = rawModels["recallScoreThreshold"];
      if (typeof rawModels["structuredOutputRequired"] === "boolean") mergedModels.structuredOutputRequired = rawModels["structuredOutputRequired"];
      if (isPlainObject5(rawModels["cacheTTL"])) {
        const rttl = rawModels["cacheTTL"];
        const newTTL = { ...DEFAULTS3.models.cacheTTL };
        if (VALID_CACHE_TTL2.has(rttl["coordinator"])) newTTL.coordinator = rttl["coordinator"];
        if (VALID_CACHE_TTL2.has(rttl["leaf"])) newTTL.leaf = rttl["leaf"];
        mergedModels.cacheTTL = newTTL;
      }
      if (typeof rawModels["importanceGate"] === "number" && rawModels["importanceGate"] >= 1 && rawModels["importanceGate"] <= 5) {
        mergedModels.importanceGate = Math.floor(rawModels["importanceGate"]);
      }
      if (typeof rawModels["ingestSimilarityGate"] === "number" && rawModels["ingestSimilarityGate"] >= 0 && rawModels["ingestSimilarityGate"] <= 1) {
        mergedModels.ingestSimilarityGate = rawModels["ingestSimilarityGate"];
      }
      if (isPlainObject5(rawModels["shortOutputThreshold"])) {
        const sot = rawModels["shortOutputThreshold"];
        const merged = {};
        for (const taskType of Object.keys(sot)) {
          if (!isPlainObject5(sot[taskType])) continue;
          const innerRaw = sot[taskType];
          const innerMerged = {};
          for (const tier of Object.keys(innerRaw)) {
            if (typeof innerRaw[tier] === "number") {
              innerMerged[tier] = innerRaw[tier];
            }
          }
          if (Object.keys(innerMerged).length > 0) merged[taskType] = innerMerged;
        }
        mergedModels.shortOutputThreshold = merged;
      }
      if (isPlainObject5(rawModels["knowledge"])) {
        const rawK = rawModels["knowledge"];
        const mergedK = { ...DEFAULTS3.models.knowledge };
        if (typeof rawK["maxDepth"] === "number" && rawK["maxDepth"] >= 1)
          mergedK.maxDepth = Math.floor(rawK["maxDepth"]);
        if (typeof rawK["maxBranching"] === "number" && rawK["maxBranching"] >= 1)
          mergedK.maxBranching = Math.floor(rawK["maxBranching"]);
        if (typeof rawK["minTopicImportance"] === "number" && rawK["minTopicImportance"] >= 0 && rawK["minTopicImportance"] <= 1)
          mergedK.minTopicImportance = rawK["minTopicImportance"];
        if (typeof rawK["relMinConf"] === "number" && rawK["relMinConf"] >= 0 && rawK["relMinConf"] <= 1)
          mergedK.relMinConf = rawK["relMinConf"];
        if (typeof rawK["maxFiles"] === "number" && rawK["maxFiles"] >= 1)
          mergedK.maxFiles = Math.floor(rawK["maxFiles"]);
        if (typeof rawK["maxTokens"] === "number" && rawK["maxTokens"] >= 1)
          mergedK.maxTokens = Math.floor(rawK["maxTokens"]);
        if (typeof rawK["batchSize"] === "number" && rawK["batchSize"] >= 1)
          mergedK.batchSize = Math.floor(rawK["batchSize"]);
        mergedModels.knowledge = mergedK;
      }
      out.models = mergedModels;
    }
    if (isPlainObject5(parsed["security"])) {
      const rawSec = parsed["security"];
      rejects.push(...validateSecurity(rawSec));
      const mergedSec = { ...DEFAULTS3.security };
      const bpp = rawSec["bypass_permissions_policy"];
      if (bpp === "deny" || bpp === "audit" || bpp === "allow") mergedSec.bypass_permissions_policy = bpp;
      out.security = mergedSec;
    }
    if (isPlainObject5(parsed["secrets_policy"])) {
      const rawSp = parsed["secrets_policy"];
      rejects.push(...validateSecretsPolicy(rawSp));
      const mergedSp = { ...DEFAULTS3.secrets_policy };
      if (Array.isArray(rawSp["env_allowlist"])) mergedSp.env_allowlist = rawSp["env_allowlist"];
      if (Array.isArray(rawSp["redaction_patterns"])) mergedSp.redaction_patterns = rawSp["redaction_patterns"];
      if (rawSp["fail_mode_durable"] === "closed" || rawSp["fail_mode_durable"] === "open") mergedSp.fail_mode_durable = rawSp["fail_mode_durable"];
      if (rawSp["fail_mode_telemetry"] === "open" || rawSp["fail_mode_telemetry"] === "closed") mergedSp.fail_mode_telemetry = rawSp["fail_mode_telemetry"];
      out.secrets_policy = mergedSp;
    }
    if (isPlainObject5(parsed["mcp"])) {
      const rawMcp = parsed["mcp"];
      rejects.push(...validateMcp(rawMcp));
      const mergedMcp = { ...DEFAULTS3.mcp };
      if (isPlainObject5(rawMcp["tool_description_hashes"])) {
        mergedMcp.tool_description_hashes = rawMcp["tool_description_hashes"];
      }
      if (typeof rawMcp["stdio_available"] === "boolean") mergedMcp.stdio_available = rawMcp["stdio_available"];
      if (typeof rawMcp["http_available"] === "boolean") mergedMcp.http_available = rawMcp["http_available"];
      if (rawMcp["bridge_package"] === null || typeof rawMcp["bridge_package"] === "string") {
        mergedMcp.bridge_package = rawMcp["bridge_package"];
      }
      out.mcp = mergedMcp;
    }
    if (isPlainObject5(parsed["capability"])) {
      const rawCapability = parsed["capability"];
      rejects.push(...validateCapability(rawCapability));
      out.capability = coerceCapabilityBlock(rawCapability);
    }
    if (typeof parsed["loops"] === "string" || parsed["loops"] === null) out.loops = parsed["loops"];
    if (typeof parsed["loop_cap"] === "number") out.loop_cap = Math.min(256, Math.max(1, parsed["loop_cap"]));
    if (typeof parsed["codex_cap"] === "number") out.codex_cap = Math.min(10, Math.max(1, parsed["codex_cap"]));
    if (typeof parsed["statusline"] === "boolean") out.statusline = parsed["statusline"];
    if (typeof parsed["adversarial_review_provider"] === "string") {
      out.adversarial_review_provider = parsed["adversarial_review_provider"];
    }
    if (isPlainObject5(parsed["defaults"])) {
      rejects.push(...validateDefaults(parsed["defaults"], selfBuild));
      const rawDefaults = parsed["defaults"];
      const knownDefaults = {};
      for (const k of Object.keys(rawDefaults)) {
        if (DEFAULTS_ALLOWED_KEYS2.has(k)) knownDefaults[k] = rawDefaults[k];
      }
      const rawCrossHost = knownDefaults["cross_host"];
      if (rawCrossHost && isPlainObject5(rawCrossHost)) {
        knownDefaults["cross_host"] = { ...DEFAULTS3.defaults.cross_host, ...rawCrossHost };
      }
      out.defaults = { ...DEFAULTS3.defaults, ...knownDefaults };
    }
    if (out.index === "off" && out.defaults) {
      out.defaults = { ...out.defaults, index: { ...out.defaults.index, enabled: false } };
    }
    return { config: out, rejects, source: "settings.json" };
  }
  return { config: {}, rejects: [], source: "none" };
}
function scaffold() {
  return JSON.stringify({ ...DEFAULTS3, _help: HELP }, null, 2) + "\n";
}
function main() {
  const { cwd: cwdFlag, mode, selfBuild, modelTier, flags } = parseArgs3(process.argv.slice(2));
  const cwd = cwdFlag ?? process.env["GUILD_CWD"] ?? process.cwd();
  ensureStorageLayout(cwd, { detectOnly: true });
  if (mode === "scaffold") {
    process.stdout.write(scaffold());
    return;
  }
  if (mode === "validate") {
    const { config: fileConfigRaw, rejects, source } = loadFileConfig(cwd, selfBuild);
    let fileConfig = fileConfigRaw;
    if (source === "settings.json") {
      try {
        fileConfig = loadLocalOverride(cwd, fileConfigRaw, selfBuild);
      } catch (e) {
        rejects.push(e.message);
        process.stderr.write(`[read-guild-config] ERROR: ${e.message}
`);
      }
    }
    if (source === "none") {
      process.stdout.write("no .guild/settings.json found \u2014 built-in defaults are valid.\n");
      return;
    }
    if (rejects.length === 0) {
      process.stdout.write(`.guild/${source}: VALID (closed-key checks pass)
`);
      return;
    }
    process.stdout.write(`.guild/${source}: INVALID \u2014 ${rejects.length} violation(s):
`);
    for (const r of rejects) process.stdout.write(`  - ${r}
`);
    process.exit(1);
    return;
  }
  const localPath = path28.join(durableGuildDir(cwd), "settings.local.json");
  let localLoadedKeys = [];
  if (fs22.existsSync(localPath)) {
    try {
      const rawLocal = JSON.parse(fs22.readFileSync(localPath, "utf8"));
      localLoadedKeys = Object.keys(rawLocal).filter((k) => !k.startsWith("_"));
      const schemaBase = DEFAULTS3;
      const basePaths = /* @__PURE__ */ new Set();
      (function collectPaths(obj, prefix = "") {
        for (const [k, v] of Object.entries(obj)) {
          const full = prefix ? `${prefix}.${k}` : k;
          basePaths.add(full);
          if (typeof v === "object" && v !== null && !Array.isArray(v)) {
            collectPaths(v, full);
          }
        }
      })(schemaBase);
      for (const key of localLoadedKeys) {
        if (!basePaths.has(key)) {
          const errMsg = `share-dot-guild: settings.local.json key '${key}' not in settings.json schema \u2014 refusing to silently extend. Declare it in settings.json first (with the team default) or remove it from settings.local.json.`;
          process.stderr.write(`[read-guild-config] ERROR: ${errMsg}
`);
          localLoadedKeys = [];
          break;
        }
      }
      if (localLoadedKeys.length > 0) {
        process.stderr.write(
          `[read-guild-config] INFO: .guild/settings.local.json loaded \u2014 ${localLoadedKeys.length} override key(s): [${localLoadedKeys.join(", ")}]
`
        );
      }
    } catch {
    }
  }
  const { config: resolved } = resolveSettings2({
    cwd,
    flags,
    selfBuild
  });
  const rigorExpanded = resolved._rigorExpanded;
  const { _rigorExpanded: _drop, ...resolvedWithout } = resolved;
  const output = {
    ...resolvedWithout,
    _rigor_expanded: rigorExpanded
  };
  if (modelTier !== void 0) {
    output["_model_tier_override"] = {
      tier: modelTier,
      source: "--model-tier CLI flag",
      note: "Top of tier precedence ladder: --model-tier > per-lane override > models.thresholds > built-in"
    };
  }
  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}
var fs22, path28, HOST_MODES2, DEFAULTS3, HELP, VALID_RIGOR2, VALID_REVIEW2, DISPATCH_HOST_IDS2, VALID_PHASES, VALID_AGENT_MODE2, VALID_MODEL_TIER, VALID_CACHE_TTL2, VALID_MODELS_KEYS, VALID_TIER_HOST_KEYS2, KNOWN_HOST_IDS3, VALID_ROLES_KEYS, VALID_SECURITY_KEYS, VALID_SECRETS_POLICY_KEYS, VALID_MCP_KEYS, VALID_INDEX_KEYS, VALID_CAPABILITY_KEYS2, DEFAULTS_ALLOWED_KEYS2;
var init_config_cli = __esm({
  "scripts/lib/core/config-cli.ts"() {
    fs22 = __toESM(require("fs"));
    path28 = __toESM(require("path"));
    init_settings_resolver2();
    init_host_registry_schema2();
    init_host_id_namespace2();
    init_host_profiles_validate2();
    init_safe_object2();
    init_config_defaults2();
    init_config2();
    init_config2();
    init_storage();
    init_ensure_storage_layout();
    HOST_MODES2 = ["read_only", "ask", "accept_edits", "auto", "bypass_all"];
    DEFAULTS3 = DEFAULTS;
    HELP = {
      rigor: "quick | standard | deep \u2014 profile knob; expands loops/caps/review depth",
      auto_approve: "[] | [spec,plan,build,qa] | [all] \u2014 opt-in autonomy; destructive/network/spend STILL ask. qa (G-14/SC-9): auto-proceed ONLY on a computed ReleaseGate PASS \u2014 a BLOCK-override and the always-ask hard set still prompt. No ops token (rails stay interactive by design).",
      review: "local | cross | off \u2014 cross engages the Claude<->Codex adversarial review broker",
      host: "canonical host id | legacy alias | auto \u2014 co-equal host adapter selection",
      roles: "per-run role pins {host,advisory,adversarial}; null = resolve via the role model (capability-matrix), or pin a canonical registry host_id. Legacy aliases normalize to canonical ids. Top-level `host` stays the dispatch-host selector; the v2 registry ids also key roles.*/host_profiles.*.",
      host_profiles: "per-host config-render overrides keyed by host_id; {} = none (defaults render from the host-registry capability rows). CLOSED entry shape: { models?: {cheap?,mid?,powerful?}, enabled?: bool }.",
      initiative_default: "null | <initiative-id> \u2014 attach runs to a durable initiative",
      index: "auto | off \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored",
      record_status_runs: "bool (default true) \u2014 OQ6 (SC-B): /guild:status records a lightweight run (run.yaml + provenance.json, runs/-only; never wiki/decisions/indexes). false = revert to historical pure-read (no run written). Default-safe-when-absent.",
      codex_skip_enforcement: '"warn" | "block" (default "warn") \u2014 FU-E codex-skip enforcement: warn surfaces the block sentinel (.guild/codex-skip-streak.json) at G-gates without stopping dispatch; block hard-refuses dispatch at the gate until the streak is cleared. Referenced by guild:codex-review and guild:review-broker.',
      agent_mode: "team | agent | subagent | auto (default) \u2014 execution backend (D5 dispatch ladder). auto: $TMUX\u2192team(in-session); tmux-installed\u2192team(new-session); independent-agents-supported\u2192agent; else\u2192subagent.",
      "workspace.mode": "auto (default) | on | off \u2014 workspace federation mode (guild.workspace.v1). auto: detect by immediate-child rule (.git/.guild). on: force workspace. off: force regular. Depth is hard-fixed at 1 \u2014 no max_depth knob. Overridden by --mode flag on workspace/detect.ts.",
      loops: "null | none|spec|plan|implementation|all|<csv> \u2014 power-user; null = derive from rigor",
      loop_cap: "int 1-256 \u2014 max rounds per adversarial loop",
      codex_cap: "int 1-10 \u2014 max rounds per Codex review gate",
      model_policy: "null | guild.model_policy.v2 object \u2014 durable operator model-routing preferences (purpose routes over selectors, never inventory). null = not configured (legacy tier maps drive generic preferences for the migration window); an object must pass the closed-key \xA75 validator or the whole policy is rejected at load.",
      "defaults.auto_learn": "bool (default false) \u2014 when true, /guild init runs the full learn-* pipeline at bootstrap (D3). Precedence: --learn CLI flag > settings.json > built-in(false).",
      "defaults.adversarial": "on | off \u2014 (off REJECTED for Guild self-build)",
      "defaults.team.size": "null (default) | <positive int> \u2014 LEGACY migration-window scheduling input (team-contracts \xA76): read as a concurrency hint clamped by verified backend capacity; NEVER a logical team-size cap (the logical team is uncapped, guild.team_proposal.v2); fails validation after the two-release window",
      "defaults.team.always_include": "[] | subset of the specialist roles",
      "defaults.review_workflow": "standard | cross | minimal \u2014 default review depth",
      "defaults.skill_policy": "standard | conservative \u2014 default skill-usage",
      "defaults.gates.auto_approve": "[] | [spec,plan,build,qa,all] \u2014 default approval-gate posture. qa auto-proceeds ONLY on a computed ReleaseGate PASS (BLOCK-override still prompts); never ops",
      "defaults.wiki.share_mode": "team | private \u2014 wiki share mode (moved here from legacy project.yaml)",
      "defaults.wiki.autopromote": "true | false (default true) \u2014 harvest auto-promotes decisions on this cwd; false = candidates-only (KTD35)",
      "defaults.quality.budget.per_class_minutes": "int > 0 \u2014 per-check-class wall-clock cap",
      "defaults.quality.budget.total_minutes": "int > 0 \u2014 whole-phase wall-clock cap",
      "defaults.reporting": "standard | quiet | verbose \u2014 default task/progress reporting",
      // ── models: block (cost-aware-tiering-and-lean-context ADR §10)
      "models.enabled": "bool (default true) \u2014 master toggle for cost-tiering. false = all lanes run at mid (current v2 behavior).",
      "models.tiers": '{cheap|mid|powerful: {<canonical-host-id>: value}} \u2014 host-agnostic tier\u2192model map. Each host value is string | {model, effort?, reasoning?, thinking?, verbosity?} | null. Object form pins a model PLUS host-defined effort/reasoning/thinking/verbosity axes, e.g. powerful: {"claude-code-cli": {model: "opus", effort: "high", reasoning: "xhigh"}}. Closed sub-keys: only model/effort/reasoning/thinking/verbosity are accepted inside the object form. null host slot = no model for that tier on that host (fall through to host mapping). Defaults: cheap=haiku, mid=sonnet, powerful=opus (plain strings). Legacy host aliases normalize to canonical ids; non-Claude host slots default to null until configured. Consumers unpack the union ONLY via resolveTierModel() (read-guild-config.ts).',
      "models.scoreWeights": "object (signal\u2192int) \u2014 auto-score rubric weights (ADR \xA72). Signals: workType, blastRadius, dependsOn, security, priorEscalation. Ship fixed; tunable per-repo.",
      "models.thresholds": "{mid:int, powerful:int} \u2014 score-band cutoffs (ADR \xA72). Default {mid:1, powerful:3}. score<mid\u2192cheap; mid\u2264score<powerful\u2192mid; score\u2265powerful\u2192powerful.",
      "models.advisorRounds": "int > 0 (default 2) \u2014 max advisor consults per lane before recording inconclusive (ADR \xA73).",
      "models.escalationMarkers": `string[] \u2014 uncertainty phrases that trigger advisor escalation (ADR \xA73). Defaults: ["I'm not sure", "unclear", "cannot determine", ...].`,
      "models.recallBeforeRead": "bool (default true) \u2014 enforce recall-before-read: query wiki before opening a file (ADR \xA74).",
      "models.recallScoreThreshold": "float 0\u20131 (default 0.4) \u2014 min BM25 recall score to skip a full file read (ADR \xA74).",
      "models.structuredOutputRequired": "bool (default true) \u2014 reject non-guild.handoff.v2 agent returns (ADR \xA75).",
      "models.cacheTTL.coordinator": '"1h" | "5m" | "off" (default "1h") \u2014 coordinator prompt-cache TTL hint (ADR \xA79).',
      "models.cacheTTL.leaf": '"1h" | "5m" | "off" (default "5m") \u2014 leaf-agent prompt-cache TTL hint (ADR \xA79).',
      "models.importanceGate": "int 1\u20135 (default 3) \u2014 min wiki importance level for routine recall (ADR \xA76).",
      "models.compositeRecall": "bool (default true) \u2014 composite recall scoring (docs/v2/knowledge-memory.html \xA7Recall scoring). true = wiki recall ranks by relevance \xD7 recency \xD7 importance and filters pages scoring below models.importanceGate. false = BM25-only ranking.",
      "models.importanceAtIngest": "bool (default true) \u2014 write-time importance-at-ingest scorer (docs/v2/knowledge-memory.html \xA7Importance-at-ingest). true = the ingest/learn path stamps each wiki page with a 1\u20135 recall_importance: score so recall reads a stable stored weight. false = recall derives the weight from the page category at query time.",
      "models.ingestSimilarityGate": "float 0\u20131 (default 0.80) \u2014 BM25 top-1 similarity threshold for the wiki ingest anomaly gate (D-INGEST-GATE). If a candidate page scores \u2265 this against existing pages, guild:wiki-ingest pauses: supersede / skip / proceed \u2014 never silently overwrites.",
      "models.shortOutputThreshold": "object (default {}) \u2014 O-3 short-output advisor trigger buckets (D-OBS-3). Shape: { [task_type]: { [tier]: number } } where numbers are output-token floors. Empty map \u21D2 O-3 trigger is silent for all (task_type, tier) buckets. Values are proposed by benchmark/src/calibrate-o3-cli.ts after \u226530 samples per bucket; operator reviews and lands them here \u2014 nothing auto-writes this key.",
      // ── security: block (v2-security-and-untrusted-content ADR — D-BYPASS)
      "security.bypass_permissions_policy": '"deny" | "audit" | "allow" (default "audit") \u2014 bypassPermissions governance during Guild-managed runs (D-BYPASS). deny: hard-block + security event (forced under auto_approve / autonomous_after_plan_approval). audit: surfaces always-ask channel + security event (default for interactive mode). allow: opt-in for interactive mode only. Guild cannot govern bypass outside its own run lifecycle.',
      // ── secrets_policy: block (v2-security-and-untrusted-content ADR — D-SECRETS)
      "secrets_policy.env_allowlist": "string[] (default []) \u2014 env var names explicitly permitted in agent-context injection. All others are redacted before context assembly.",
      "secrets_policy.redaction_patterns": "string[] (default []) \u2014 regex patterns applied as the first stage of the 3-stage secrets scrubber (prefix regexes \u2192 Shannon-entropy \u2192 file-path context). Run over all .guild/ artifact writes.",
      "secrets_policy.fail_mode_durable": '"closed" | "open" (default "closed") \u2014 on scrub failure for durable shared-git artifacts (handoff, provenance, wiki, review): closed = block the write + surface always-ask; open = warn + proceed.',
      "secrets_policy.fail_mode_telemetry": '"open" | "closed" (default "open") \u2014 on scrub failure for local gitignored telemetry writes (runs/<id>/logs/*.jsonl): open = warn + security event + proceed; closed = block.',
      // ── mcp: block (v2-security-and-untrusted-content ADR — D-MCP)
      "mcp.tool_description_hashes": "object (default {}) \u2014 map of MCP tool-name \u2192 SHA-256 hash of the tool description string (description only; see hooks/lib/security/mcp-hash-pin.ts hashDescription), pinned at /guild:config init time (D-MCP PI-6). PreToolUse compares the live hash per call. Drift triggers a warn+gate-on-approval. Re-pin via /guild:config update-mcp-hashes.",
      // ── defaults.index: block — retired in 3.4.0; the keys stay accepted so old settings validate.
      "defaults.index.enabled": "bool \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.kg_node_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.kg_size_threshold_mb": "number \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.links_edge_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.runs_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      "defaults.index.wiki_file_threshold": "int \u2014 retired in 3.4.0 (index.sqlite was removed); accepted and ignored.",
      // ── defaults.cross_host: block (v2-cross-host-orchestration ADR — CR-1/CH-1)
      "defaults.cross_host.enabled": "bool (default false) \u2014 THE local-vs-remote switch. false (default) \u21D2 EVERYTHING RUNS LOCALLY (single-host, byte-identical to today; no SSH, ever). true \u21D2 a specialist may run on a remote host, but ONLY when ALL of: (1) this is true, (2) the specialist is routed to a remote host (team.yaml `host:` / capability routing), (3) that host has an endpoint in defaults.cross_host.hosts, and (4) the pre-dispatch capability probe confirms the host has the brand CLI + tmux (missing \u21D2 fail-fast, nothing spawned). Otherwise the lane stays local (or falls back to Claude per fallback_to_claude). Env override: GUILD_CROSS_HOST_ENABLED=1 (env wins). SECURITY: enables SSH dispatch \u2014 ssh keys/agent only, no passwords.",
      "defaults.cross_host.hosts": "object { <host_id>: { address: string, port?: number, user?: string } } \u2014 SSH endpoint config keyed by guild.host_capability.v1 host_id. SECURITY: address/port/user ONLY \u2014 NO secrets, NO passwords. Auth via ssh keys/agent. Non-standard ports: prefer ~/.ssh/config Host entries over the port field.",
      // ── R-009: statusline
      statusline: "bool (default false) \u2014 enable the Guild status-line pane (R-009). When true, the skill orchestrator sets GUILD_STATUSLINE=1 in the session env before invoking the launcher; statusline-guild.sh reads the flag to enable the tmux status pane. CLI flag: --statusline. Config: config set statusline true --scope project",
      // ── R-019: mcp transport availability
      "mcp.stdio_available": "bool (default true) \u2014 MCP stdio transport available (R-019, FDC-13). true for Claude Code CLI/Desktop; consumed by hooks/lib/security/config.ts McpAvailability.",
      "mcp.http_available": "bool (default false) \u2014 MCP HTTP transport available (R-019, FDC-13). true for Claude Code Web and some enterprise setups.",
      "mcp.bridge_package": "string|null (default null) \u2014 MCP bridge package name for restricted-transport envs (R-019, FDC-13). null = no bridge. Used by pi-adapter and antigravity connectors.",
      // ── R-008: adversarial_review_provider
      adversarial_review_provider: '"auto" | <provider-id> (default "auto") \u2014 pin the cross-review provider (R-008, v2-cross-host-orchestration ADR). Only honored when review=cross. "auto" \u21D2 provider-detect.ts selects the best available provider. Explicit IDs: "codex-plugin", "codex-cli". Set via: config set adversarial_review_provider codex-plugin',
      // ── R-015: defaults.cross_host.fallback_to_claude
      "defaults.cross_host.fallback_to_claude": "bool (default true) \u2014 CR-3 level-4 Claude-only fallback (v2-cross-host-orchestration ADR CR-3). When true, the host-router falls back to the Claude host if no non-Claude host can satisfy a lane. Consumed by host-router.ts RouteOptions.fallbackToClaude.",
      // ── R-016: defaults.retry.* + defaults.resume.*
      "defaults.retry.max_attempts": "int \u2265 1 (default 1) \u2014 max retry attempts per lane on transient failure (v2-runtime-and-execution-model.md \xA7retry). 1 = no retry.",
      "defaults.retry.backoff": '"immediate" | "linear" | "exponential" (default "exponential") \u2014 backoff strategy between retries.',
      "defaults.resume.enabled": "bool (default true) \u2014 enable lane resume from checkpoint on failure (v2-runtime-and-execution-model.md \xA7resume).",
      // ── R-017: defaults.heartbeat_timeout_ms
      "defaults.heartbeat_timeout_ms": "int > 0 (default 600000 ms = 10 min) \u2014 staleness threshold for the heartbeat sentinel. hooks/lib/heartbeat.ts:153 reads this via tolerant reader (fallback = DEFAULT_HEARTBEAT_TIMEOUT_MS). Adding to the closed-key set lets config validate accept it and config set write it.",
      // ── R-018: defaults.capability_manifest_ttl_s
      "defaults.capability_manifest_ttl_s": "number > 0 (default 3600 s = 1 hour) \u2014 host capability manifest freshness TTL (v2-cross-host-orchestration ADR CR-5). Consumed by host-router.ts RouteOptions.manifestTtlS.",
      // ── plugin-update-lifecycle AC-6: defaults.update
      "defaults.update": '{ mode: "auto"|"notify"|"off" (default "notify"), cadence_hours: number > 0 (default 24) } \u2014 channel-aware update-check behavior. Consumed by hooks/update-check.ts (SessionStart signal + background cache refresh) and guild-run update. Dev/symlink installs are always excluded.',
      // ── R-020: defaults.allowed_tools
      "defaults.allowed_tools": "string[] (default []) \u2014 explicit allowed-tools list (guild-boundary-config-and-tracking.md Decision F). Replaces, not extends, the shared tool allow-list. [] \u21D2 no restriction.",
      // ── rf-wi-01 (G1): host_mode + defaults.lean_lead.* + defaults.lifecycle_gate.*
      host_mode: `read_only|ask|accept_edits|auto|bypass_all|null (default null) \u2014 the sanctioned, schema-registered P1-L10 host-autonomy override (permission-policy-schema.ts HOST_MODES). null = no override (host default "ask" applies, lifted to bypass_all for unattended local tmux team panes per issue #54's resolveTeamPaneHostMode). NEVER lifts a Guild lifecycle gate (host_mode \u22A5 guild_gates orthogonality invariant) \u2014 see permission-policy.ts. NOT under security. \u2014 the #54 lane reverted an ad-hoc security.host_mode key for bypassing this schema; this is the registered replacement.`,
      "defaults.lean_lead.enabled": 'bool (default true) \u2014 master toggle for the lean-lead inline-shortcut-expired advisory (hooks/lib/lean-lead-guard.ts, SKILL.md "Inline shortcut under high autonomy").',
      "defaults.lean_lead.hands_on_edit_threshold": "int >= 1 (default 8) \u2014 direct lead Edit/Write ops (while lanes are open) before the advisory fires. A non-positive/non-integer override is ignored (guard degrades to default).",
      "defaults.lifecycle_gate.enabled": "bool (default true) \u2014 master toggle for the lifecycle-gate ad-hoc-activity advisory (hooks/lib/lifecycle-gate.ts).",
      "defaults.lifecycle_gate.adhoc_activity_threshold": "int >= 1 (default 20) \u2014 ad-hoc (non-skill) activity count before the lifecycle-gate advisory fires. A non-positive/non-integer override is ignored (guard degrades to default).",
      // ── Issue #93: defaults.dispatch.block_unmarked_lanes
      "defaults.dispatch.block_unmarked_lanes": "bool (default false) \u2014 STRICT mode for the #56 backend-degradation guard (hooks/lib/backend-degradation.ts). When true, a Guild lane dispatch carrying NO structured producer marker (prompt_only evidence) is BLOCKED under a resolved team backend instead of merely recorded, and a lane whose env carries lane carriers but no GUILD_DISPATCH_PRODUCER marker (carrier_only, #144) is BLOCKED in every agent_mode. Default false keeps the no-false-positive-on-a-quoted-brief invariant: a lane brief merely QUOTED in a prompt grades prompt_only too. The GUILD_BLOCK_UNMARKED_LANES env var overrides this per session, in BOTH directions.",
      _precedence: "CLI flag > --rigor profile > settings.json > built-in default. For model tier: --model-tier=cheap|mid|powerful > per-lane plan override > models.tiers/thresholds > built-in.",
      _docs: "Canonical schema: architecture/command-surface.md \xA74.4. Regenerate with: /guild config init"
    };
    VALID_RIGOR2 = /* @__PURE__ */ new Set(["quick", "standard", "deep"]);
    VALID_REVIEW2 = /* @__PURE__ */ new Set(["local", "cross", "off"]);
    DISPATCH_HOST_IDS2 = new Set(
      HOST_IDS.filter((id) => HOST_REGISTRY_ROWS[id].dispatch_selectable === true)
    );
    VALID_PHASES = /* @__PURE__ */ new Set(["spec", "plan", "build", "qa", "all"]);
    VALID_AGENT_MODE2 = /* @__PURE__ */ new Set(["team", "agent", "subagent", "auto"]);
    VALID_MODEL_TIER = /* @__PURE__ */ new Set(["cheap", "mid", "powerful"]);
    VALID_CACHE_TTL2 = /* @__PURE__ */ new Set(["1h", "5m", "off"]);
    VALID_MODELS_KEYS = /* @__PURE__ */ new Set([
      "enabled",
      "tiers",
      "scoreWeights",
      "thresholds",
      "advisorRounds",
      "escalationMarkers",
      "recallBeforeRead",
      "recallScoreThreshold",
      "structuredOutputRequired",
      "cacheTTL",
      "importanceGate",
      "compositeRecall",
      "importanceAtIngest",
      "ingestSimilarityGate",
      "shortOutputThreshold",
      "knowledge"
    ]);
    VALID_TIER_HOST_KEYS2 = new Set(HOST_IDS);
    KNOWN_HOST_IDS3 = new Set(HOST_IDS);
    VALID_ROLES_KEYS = /* @__PURE__ */ new Set(["host", "advisory", "adversarial"]);
    VALID_SECURITY_KEYS = /* @__PURE__ */ new Set(["bypass_permissions_policy"]);
    VALID_SECRETS_POLICY_KEYS = /* @__PURE__ */ new Set([
      "env_allowlist",
      "redaction_patterns",
      "fail_mode_durable",
      "fail_mode_telemetry"
    ]);
    VALID_MCP_KEYS = /* @__PURE__ */ new Set([
      "tool_description_hashes",
      "stdio_available",
      // R-019: bool — stdio transport available
      "http_available",
      // R-019: bool — HTTP transport available
      "bridge_package"
      // R-019: string|null — bridge package name
    ]);
    VALID_INDEX_KEYS = /* @__PURE__ */ new Set([
      "enabled",
      "kg_node_threshold",
      "kg_size_threshold_mb",
      "links_edge_threshold",
      "runs_threshold",
      "wiki_file_threshold"
    ]);
    VALID_CAPABILITY_KEYS2 = /* @__PURE__ */ new Set([
      "resolver_mode",
      "suggestion_budget",
      "starter_roles",
      "auto_create_policy"
    ]);
    DEFAULTS_ALLOWED_KEYS2 = /* @__PURE__ */ new Set([
      "auto_learn",
      // D3: bool, default false
      "adversarial",
      "team",
      "review_workflow",
      "skill_policy",
      "gates",
      "wiki",
      "quality",
      "reporting",
      "index",
      // retired in 3.4.0; accepted and ignored
      "cross_host",
      // CR-1/CH-1: cross-host SSH endpoint config (R-015 adds fallback_to_claude)
      "retry",
      // R-016: { max_attempts: int, backoff: "immediate"|"linear"|"exponential" }
      "resume",
      // R-016: { enabled: bool }
      "heartbeat_timeout_ms",
      // R-017: int ms (hooks/lib/heartbeat.ts tolerant reader)
      "capability_manifest_ttl_s",
      // R-018: number s (host-router.ts CR-5 manifest freshness)
      "update",
      // plugin-update-lifecycle AC-6: { mode: "auto"|"notify"|"off", cadence_hours: number }
      "allowed_tools",
      // R-020: string[] (boundary-config-and-tracking Decision F)
      "lean_lead",
      // rf-wi-01 (G1): { enabled: bool, hands_on_edit_threshold: int }
      "lifecycle_gate",
      // rf-wi-01 (G1): { enabled: bool, adhoc_activity_threshold: int }
      "dispatch"
      // #93: { block_unmarked_lanes: bool }
    ]);
  }
});

// scripts/config-cmd.ts
var config_cmd_exports = {};
__export(config_cmd_exports, {
  CONFIG_SUBCOMMANDS: () => CONFIG_SUBCOMMANDS,
  cmdProvidersDetect: () => cmdProvidersDetect,
  cmdUiSet: () => cmdUiSet,
  cmdUpdateMcpHashes: () => cmdUpdateMcpHashes
});
module.exports = __toCommonJS(config_cmd_exports);
var fs23 = __toESM(require("fs"));
var path30 = __toESM(require("path"));
init_settings_resolver2();
init_safe_object2();

// scripts/lib/config-reconcile.ts
var nodeFs = __toESM(require("fs"));
var path29 = __toESM(require("path"));

// scripts/lib/config-reconcile-contract.ts
var RECONCILE_MODES = Object.freeze(["check", "sync", "repair"]);
var FIELD_PROVENANCE = Object.freeze(["default", "user", "reconciled"]);
function reconcile(schema, current, mode, now, isValidValue = defaultIsValidValue) {
  const findings = [];
  let wrote = false;
  for (const spec of schema) {
    const cur = current[spec.key];
    if (cur === void 0) {
      if (mode === "check") {
        findings.push({
          key: spec.key,
          status: "missing",
          action: "none",
          resolved_value: void 0,
          resolved_provenance: "default"
        });
      } else {
        findings.push({
          key: spec.key,
          status: "missing",
          action: "fill-default",
          resolved_value: spec.default,
          resolved_provenance: "reconciled"
        });
        wrote = true;
      }
      continue;
    }
    if (cur.provenance === "user") {
      findings.push({
        key: spec.key,
        status: "user-override-kept",
        action: "none",
        resolved_value: cur.value,
        resolved_provenance: "user"
      });
      continue;
    }
    const valid = isValidValue(spec, cur.value);
    if (!valid && mode === "repair" && spec.security_sensitive) {
      if (spec.most_restrictive !== void 0) {
        findings.push({
          key: spec.key,
          status: "malformed",
          action: "repair-most-restrictive",
          resolved_value: spec.most_restrictive,
          resolved_provenance: "reconciled"
        });
        wrote = true;
      } else {
        findings.push({
          key: spec.key,
          status: "malformed",
          action: "security-hold",
          resolved_value: cur.value,
          resolved_provenance: cur.provenance
        });
      }
    } else if (!valid && mode === "repair") {
      findings.push({
        key: spec.key,
        status: "malformed",
        action: "repair-default",
        resolved_value: spec.default,
        resolved_provenance: "reconciled"
      });
      wrote = true;
    } else if (!valid) {
      findings.push({
        key: spec.key,
        status: "malformed",
        action: "none",
        resolved_value: cur.value,
        resolved_provenance: cur.provenance
      });
    } else {
      findings.push({
        key: spec.key,
        status: "ok",
        action: "none",
        resolved_value: cur.value,
        resolved_provenance: cur.provenance
      });
    }
  }
  void now;
  return { mode, findings, wrote };
}
function defaultIsValidValue(spec, value) {
  switch (spec.type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    case "enum":
      if (value === null && spec.nullable) return true;
      return typeof value === "string" && !!spec.enum_values?.includes(value);
    default:
      return false;
  }
}

// scripts/read-guild-config.ts
init_config_cli();
if (require.main === module && /^read-guild-config\.[cm]?[jt]s$/.test((process.argv[1] ?? "").split(/[\\/]/).pop() ?? "")) {
  const { __main } = (init_config_cli(), __toCommonJS(config_cli_exports));
  __main();
}

// scripts/lib/config-schema.ts
init_kernel();
init_config_defaults2();
var HOST_MODES3 = ["read_only", "ask", "accept_edits", "auto", "bypass_all"];
function isSecuritySensitiveKey(key) {
  return key === "auto_approve" || key === "defaults.gates.auto_approve" || key === "codex_skip_enforcement" || key.startsWith("security.") || key.startsWith("secrets_policy.") || key.startsWith("defaults.cross_host") || key === "mcp.tool_description_hashes" || // rf-wi-01 (G1): host_mode governs P1-L10 host autonomy (bypass_all can disable a
  // host's native tool-permission prompt) — the sanctioned, schema-registered
  // replacement for the ad-hoc `security.host_mode` key the #54 lane reverted.
  key === "host_mode" || // #93 (codex-review round-2 P1): this key governs a PreToolUse PERMISSION
  // decision — when true, an unmarked lane dispatch is DENIED. Turning it off
  // removes that denial, which is the same "silently weakened enforcement"
  // shape `codex_skip_enforcement` above is classified for. Deliberately
  // registered with NO `most_restrictive`: fail-closed repair would coerce a
  // merely-CORRUPTED value to `true` and start blocking real dispatches (a
  // quoted lane brief grades `prompt_only` too), turning a config-corruption
  // event into a work stoppage. Without a `most_restrictive` target the F4 path
  // takes the `security-hold` branch instead — the malformed value is left
  // untouched and SURFACED to the operator, never silently resolved to `false`.
  key === "defaults.dispatch.block_unmarked_lanes" || // Knowledge egress: which destinations may receive document and query text.
  key === "embeddings.consented_destinations" || key === "remote_store.consented_destinations";
}
function isPlainObject6(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isLeaf(v) {
  if (!isPlainObject6(v)) return true;
  return Object.keys(v).length === 0;
}
function flattenSettings(obj, prefix = "") {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (prefix === "" && k === "_help") continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (isLeaf(v)) out[key] = v;
    else Object.assign(out, flattenSettings(v, key));
  }
  return out;
}
function setDotted(target, dottedKey, value) {
  const parts = dottedKey.split(".");
  let node = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!isPlainObject6(node[p])) node[p] = {};
    node = node[p];
  }
  node[parts[parts.length - 1]] = value;
}
function inferType(value) {
  if (Array.isArray(value)) return "array";
  if (value === null) return "object";
  switch (typeof value) {
    case "string":
      return "string";
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    default:
      return "object";
  }
}
var SECURITY_ENUM_OVERRIDES = {
  "security.bypass_permissions_policy": { enum_values: ["deny", "audit", "allow"], most_restrictive: "deny" },
  codex_skip_enforcement: { enum_values: ["warn", "block"], most_restrictive: "block" },
  "secrets_policy.fail_mode_durable": { enum_values: ["closed", "open"], most_restrictive: "closed" },
  "secrets_policy.fail_mode_telemetry": { enum_values: ["open", "closed"], most_restrictive: "closed" }
};
var SECURITY_MOST_RESTRICTIVE_NONENUM = {
  auto_approve: [],
  "defaults.gates.auto_approve": []
};
var NULLABLE_ENUM_OVERRIDES = {
  host_mode: { enum_values: HOST_MODES3, most_restrictive: "read_only" }
};
var PLAIN_ENUM_OVERRIDES = {
  "capability.resolver_mode": { enum_values: CAPABILITY_RESOLVER_MODES },
  "capability.auto_create_policy": { enum_values: CAPABILITY_AUTO_CREATE_POLICIES },
  "embeddings.provider": { enum_values: ["none", "local", "hosted"] },
  "embeddings.max_sensitivity": { enum_values: ["public", "internal", "confidential", "restricted"] },
  "remote_store.provider": { enum_values: ["none", "pgvector", "qdrant"] },
  "remote_store.max_sensitivity": { enum_values: ["public", "internal", "confidential", "restricted"] },
  "runtime.bun": { enum_values: ["auto", "always", "never"] }
};
var CONFIG_SCHEMA = deepFreeze((() => {
  const flat = flattenSettings(DEFAULTS3);
  return Object.entries(flat).map(([key, def]) => {
    const override = SECURITY_ENUM_OVERRIDES[key];
    const nullableEnum = NULLABLE_ENUM_OVERRIDES[key];
    const plainEnum = PLAIN_ENUM_OVERRIDES[key];
    const spec = {
      key,
      type: override || nullableEnum || plainEnum ? "enum" : inferType(def),
      default: def,
      scope: "project",
      security_sensitive: isSecuritySensitiveKey(key)
    };
    if (override) {
      spec.enum_values = override.enum_values;
      spec.most_restrictive = override.most_restrictive;
    } else if (nullableEnum) {
      spec.enum_values = nullableEnum.enum_values;
      spec.nullable = true;
      spec.most_restrictive = nullableEnum.most_restrictive;
    } else if (plainEnum) {
      spec.enum_values = plainEnum.enum_values;
    } else if (key in SECURITY_MOST_RESTRICTIVE_NONENUM) {
      spec.most_restrictive = SECURITY_MOST_RESTRICTIVE_NONENUM[key];
    }
    return spec;
  });
})());

// scripts/lib/config-reconcile.ts
init_config2();
init_storage();
init_config_defaults2();
function defaultReconcileIO() {
  return {
    readFileText: (p) => {
      try {
        return nodeFs.readFileSync(p, "utf8");
      } catch {
        return null;
      }
    },
    writeFileText: (p, text) => nodeFs.writeFileSync(p, text, "utf8"),
    removeFile: (p) => {
      try {
        nodeFs.unlinkSync(p);
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
      }
    },
    ensureDir: (p) => nodeFs.mkdirSync(p, { recursive: true })
  };
}
function durableDir(cwd) {
  return createGuildStorage(cwd, { activeRoot: cwd, profile: "standalone" }).root.durable;
}
function settingsPathFor(cwd) {
  return path29.join(durableDir(cwd), "settings.json");
}
function provenancePathFor(cwd) {
  return path29.join(durableDir(cwd), "settings.provenance.json");
}
function parseJsonObject(text) {
  if (text === null) return null;
  try {
    const v = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function deepCloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULTS3));
}
function reconcileConfig(opts) {
  const io = opts.io ?? defaultReconcileIO();
  const settingsPath = settingsPathFor(opts.cwd);
  const provenancePath = provenancePathFor(opts.cwd);
  const existingObj = parseJsonObject(io.readFileText(settingsPath));
  const sidecar = parseJsonObject(io.readFileText(provenancePath)) ?? {};
  const flatExisting = existingObj ? flattenSettings({ ...existingObj }) : {};
  const current = {};
  for (const [key, value] of Object.entries(flatExisting)) {
    const rec = sidecar[key];
    current[key] = {
      key,
      value,
      provenance: rec?.provenance ?? "user",
      last_reconciled_at: rec?.last_reconciled_at ?? null
    };
  }
  const isValid = (spec, value) => {
    const semantic = isValidCapabilityValue(spec.key, value);
    if (semantic !== void 0) return semantic;
    return JSON.stringify(value) === JSON.stringify(spec.default) || defaultIsValidValue(spec, value);
  };
  const result = reconcile(CONFIG_SCHEMA, current, opts.mode, opts.now, isValid);
  if (opts.mode === "check") {
    return { ...result, settings_path: settingsPath, changed: false };
  }
  const merged = deepCloneDefaults();
  for (const f of result.findings) {
    setDotted(merged, f.key, f.resolved_value);
  }
  const schemaKeys = new Set(CONFIG_SCHEMA.map((s) => s.key));
  for (const [key, value] of Object.entries(flatExisting)) {
    if (!schemaKeys.has(key)) setDotted(merged, key, value);
  }
  const nextSettingsText = JSON.stringify({ ...merged, _help: HELP }, null, 2) + "\n";
  const nextProvenance = {};
  for (const f of result.findings) {
    const wasWritten = f.action === "fill-default" || f.action === "repair-default";
    nextProvenance[f.key] = {
      provenance: f.resolved_provenance,
      last_reconciled_at: wasWritten ? opts.now : sidecar[f.key]?.last_reconciled_at ?? null
    };
  }
  const nextProvenanceText = JSON.stringify(nextProvenance, null, 2) + "\n";
  const prevSettingsText = io.readFileText(settingsPath);
  const prevProvenanceText = io.readFileText(provenancePath);
  const settingsChanged = prevSettingsText !== nextSettingsText;
  const provenanceChanged = prevProvenanceText !== nextProvenanceText;
  if (settingsChanged || provenanceChanged) {
    io.ensureDir(path29.dirname(settingsPath));
    if (settingsChanged) io.writeFileText(settingsPath, nextSettingsText);
    if (provenanceChanged) io.writeFileText(provenancePath, nextProvenanceText);
  }
  const floorWritten = writePolicyFloor(io, opts.cwd, merged);
  return {
    ...result,
    settings_path: settingsPath,
    changed: settingsChanged || provenanceChanged || floorWritten
  };
}
function writePolicyFloor(io, cwd, merged) {
  const target = createGuildStorage(cwd, { activeRoot: cwd, profile: "standalone" }).project.config();
  const existingText = io.readFileText(target);
  const existing = parseJsonObject(existingText) ?? {};
  const flatExistingPolicy = flattenSettings({ ...existing });
  const next = JSON.parse(JSON.stringify(existing));
  let added = 0;
  for (const [key, value] of Object.entries(flattenSettings({ ...merged }))) {
    const canonical = canonicalPolicyKey(key);
    if (!isPolicyKey(canonical)) continue;
    if (findHostIdentity(canonical, value) !== null) continue;
    if (canonical in flatExistingPolicy) continue;
    setDotted(next, canonical, value);
    added += 1;
  }
  if (added === 0) return false;
  const text = JSON.stringify(next, null, 2) + "\n";
  if (text === existingText) return false;
  io.ensureDir(path29.dirname(target));
  io.writeFileText(target, text);
  return true;
}
function summarizeReconcile(r) {
  const counts = r.findings.reduce((acc, f) => {
    acc[f.status] = (acc[f.status] ?? 0) + 1;
    return acc;
  }, {});
  const parts = Object.entries(counts).map(([s, n]) => `${s}:${n}`);
  return `reconcile ${r.mode} \u2014 ${parts.join(", ") || "no fields"}; ${r.changed ? "wrote" : "no-write"} ${r.settings_path}`;
}

// scripts/config-cmd.ts
init_config_defaults2();
init_host_registry_schema2();
init_host_id_namespace2();

// scripts/lib/provider-detect.ts
init_config2();

// scripts/lib/permission-policy-schema.ts
init_kernel();
var HOST_MODES4 = Object.freeze(["read_only", "ask", "accept_edits", "auto", "bypass_all"]);
var GUILD_GATES = Object.freeze(["ask", "auto-safe", "ask-on-block", "never-auto"]);
var PHASES = Object.freeze(["init", "ideate", "plan", "build", "qa", "ops"]);
var GATE_TYPES = Object.freeze(["plan", "qa", "release", "ops", "security", "destructive"]);
var BYPASS_POLICIES = Object.freeze(["audit", "allow", "deny"]);
var NEVER_AUTONOMOUS_GATES = sealSet(["ops", "destructive"], "NEVER_AUTONOMOUS_GATES");
var ALWAYS_ASK_HARD_SET = sealSet(["release", "security", "ops", "destructive"], "ALWAYS_ASK_HARD_SET");
var BASELINE_DEFAULT_CONFIG = {
  auto_approve: [],
  bypass_permissions_policy: "audit"
};
function cellKey(phase, gate) {
  return `${phase}.${gate}`;
}
function resolveBaselineGolden(config = BASELINE_DEFAULT_CONFIG) {
  const out = {};
  const approved = new Set(config.auto_approve);
  const allApproved = approved.has("all");
  for (const phase of PHASES) {
    for (const gate of GATE_TYPES) {
      const phaseApproved = allApproved || approved.has(phase);
      const guild_gates = phaseApproved && !ALWAYS_ASK_HARD_SET.has(gate) ? "auto-safe" : "ask";
      out[cellKey(phase, gate)] = {
        host_mode: "ask",
        guild_gates,
        bypass: config.bypass_permissions_policy
      };
    }
  }
  return out;
}
var HOST_MODE_SET = new Set(HOST_MODES4);
var GUILD_GATE_SET = new Set(GUILD_GATES);
var BYPASS_SET = new Set(BYPASS_POLICIES);

// scripts/lib/permission-policy.ts
init_config2();

// scripts/lib/host-headless-argv.ts
var HEADLESS_ARGV = Object.freeze({
  opencode: ["run", "prompt"],
  "gemini-cli": ["-p", "prompt"],
  "qwen-code": ["-p", "prompt"],
  goose: ["run", "-t", "prompt"],
  cline: ["prompt"],
  "factory-droid": ["exec", "prompt"],
  amp: ["-x", "prompt"],
  aider: ["--message", "prompt"]
});

// scripts/lib/host-registry.ts
init_config2();

// scripts/lib/capability/rank.ts
init_config2();

// scripts/lib/guild-run-wrapper.ts
var AUTONOMY_ORDER = Object.freeze([
  "read_only",
  "ask",
  "accept_edits",
  "auto",
  "bypass_all"
]);

// scripts/lib/permission-policy.ts
var RUNTIME_DEFAULT_CONFIG = {
  auto_approve: [],
  bypass_permissions_policy: "audit"
};
var AUTO_APPROVE_TOKEN_TO_PHASE = {
  spec: "ideate",
  plan: "plan",
  build: "build"
  // "all" intentionally NOT mapped here — passed through as the sentinel.
};
function toPhaseApprovals(autoApprove) {
  const out = [];
  for (const tok of autoApprove) {
    if (tok === "all") {
      out.push("all");
      continue;
    }
    out.push(AUTO_APPROVE_TOKEN_TO_PHASE[tok] ?? tok);
  }
  return out;
}
function resolvePermissionPolicy(config = RUNTIME_DEFAULT_CONFIG) {
  const baselineConfig = {
    auto_approve: toPhaseApprovals(config.auto_approve),
    bypass_permissions_policy: config.bypass_permissions_policy
  };
  const table = resolveBaselineGolden(baselineConfig);
  const byPhase = config.host_mode_by_phase;
  const global = config.host_mode;
  if (!global && (!byPhase || Object.keys(byPhase).length === 0)) {
    return table;
  }
  const out = {};
  for (const phase of PHASES) {
    const override = byPhase?.[phase] ?? global;
    for (const gate of GATE_TYPES) {
      const k = cellKey(phase, gate);
      const cell = table[k];
      out[k] = override ? { ...cell, host_mode: override } : cell;
    }
  }
  return out;
}

// scripts/lib/config-render.ts
init_kernel();
init_host_registry_schema2();

// scripts/lib/shared/secret-patterns.ts
init_security();

// scripts/lib/config-render.ts
var LOCAL_SOURCES = sealSet([
  "workspace-local",
  "project-local"
], "LOCAL_SOURCES");
function compileOperatorPatterns(patterns) {
  if (!patterns || patterns.length === 0) return [];
  const out = [];
  for (const p of patterns) {
    try {
      out.push([new RegExp(p, "g"), "operator-pattern"]);
    } catch {
    }
  }
  return out;
}
function scanSecret(value, operatorPatterns) {
  const hits = [];
  let out = value;
  for (const [re, label] of [...operatorPatterns, ...SECRET_PATTERNS]) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    if (g.test(out)) {
      hits.push(label);
      out = out.replace(
        new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"),
        `<SECRET-REDACTED:${label}>`
      );
    }
  }
  return { redacted: out, hits };
}
function redactDeep(value, fieldPath, operatorPatterns, redactions) {
  if (typeof value === "string") {
    const { redacted, hits } = scanSecret(value, operatorPatterns);
    for (const label of hits) {
      redactions.push({ field: fieldPath, reason: "secret", detail: label });
    }
    return redacted;
  }
  if (Array.isArray(value)) {
    return value.map((v, i) => redactDeep(v, `${fieldPath}[${i}]`, operatorPatterns, redactions));
  }
  if (value !== null && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = redactDeep(v, fieldPath ? `${fieldPath}.${k}` : k, operatorPatterns, redactions);
    }
    return out;
  }
  return value;
}
function localSourceOf(dottedKey, sources) {
  if (!sources) return void 0;
  const parts = dottedKey.split(".");
  for (let i = parts.length; i >= 1; i--) {
    const prefix = parts.slice(0, i).join(".");
    const src = sources[prefix];
    if (src && LOCAL_SOURCES.has(src)) return src;
  }
  return void 0;
}
function localTaint(dottedKey, sources) {
  if (!sources) return void 0;
  const anc = localSourceOf(dottedKey, sources);
  if (anc) return anc;
  const descPrefix = `${dottedKey}.`;
  for (const k of Object.keys(sources)) {
    if (k.startsWith(descPrefix)) {
      const src = sources[k];
      if (src && LOCAL_SOURCES.has(src)) return src;
    }
  }
  return void 0;
}
function isLocalScoped(dottedKey, sources) {
  return localSourceOf(dottedKey, sources) !== void 0;
}
var PERMISSION_FEEDER_KEYS = ["auto_approve", "security.bypass_permissions_policy", "host_mode"];
function permissionFeederLocalSource(sources) {
  for (const k of PERMISSION_FEEDER_KEYS) {
    const src = localTaint(k, sources);
    if (src) return `${k} (${src})`;
  }
  return void 0;
}
function tierHostKey(hostId) {
  return hostId;
}
function modelForTier(config, entry, tier, sources, redactions) {
  const slot = tierHostKey(entry.host_id);
  if (slot) {
    const tierMap = config.models?.tiers?.[tier];
    const raw = tierMap ? tierMap[slot] : void 0;
    const m = normalizeModelValue(raw);
    if (m !== null) {
      const dotted = `models.tiers.${tier}.${slot}`;
      const localSrc = localTaint(dotted, sources);
      if (localSrc) {
        redactions.push({ field: dotted, reason: "local-scope", detail: localSrc });
      } else {
        return m;
      }
    }
  }
  const capModel = entry.capabilities.models?.[tier]?.model;
  return typeof capModel === "string" && capModel.trim() ? capModel : null;
}
function readHostProfile(config, hostId) {
  const hp = config.host_profiles;
  if (!hp || typeof hp !== "object" || Array.isArray(hp)) return null;
  const entry = hp[hostId];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  return entry;
}
function normalizeModelValue(v) {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (v !== null && typeof v === "object" && !Array.isArray(v)) {
    const m = v["model"];
    if (typeof m === "string" && m.trim()) return m.trim();
  }
  return null;
}
function renderHostConfig(hostId, input) {
  const entry = HOST_REGISTRY_ROWS[hostId];
  const { config, permissions, sources, options } = input;
  const operatorPatterns = compileOperatorPatterns(options.redactionPatterns);
  const failMode = options.failMode ?? "closed";
  const sourceVersion = options.sourceVersion ?? "unknown";
  const unsupported = [];
  const redactions = [];
  const caps = entry.capabilities;
  const out = {
    schema_version: "guild.host_config_render.v1",
    host_id: hostId,
    family: entry.family,
    surface_kind: entry.surface_kind,
    provenance: entry.provenance,
    ok: true,
    blocked: false,
    _local_guard: sources ? "enforced" : "unverified",
    _rendered_at: options.renderedAt,
    _source_version: sourceVersion
  };
  if (permissions && Object.keys(permissions).length > 0) {
    if (caps.permissions?.ask) {
      const feederLocal = permissionFeederLocalSource(sources);
      if (feederLocal) {
        redactions.push({ field: "permissions", reason: "local-scope", detail: `feeder ${feederLocal}` });
      } else {
        const bypassPolicy = config.security?.bypass_permissions_policy;
        if (bypassPolicy === "allow" && !caps.permissions?.bypass_prompts) {
          unsupported.push({
            field: "security.bypass_permissions_policy",
            reason: `host "${hostId}" cannot bypass tool-permission prompts (caps.permissions.bypass_prompts=false); "allow" degrades to audited`
          });
        }
        out.permissions = guardLocal("permissions", permissions, sources, redactions);
      }
    } else {
      unsupported.push({
        field: "permissions",
        reason: `host "${hostId}" has no native tool-permission prompt surface (caps.permissions.ask=false); Guild gates run as explicit lifecycle steps`
      });
    }
  }
  const models = {
    cheap: modelForTier(config, entry, "cheap", sources, redactions),
    mid: modelForTier(config, entry, "mid", sources, redactions),
    powerful: modelForTier(config, entry, "powerful", sources, redactions)
  };
  const profile = readHostProfile(config, hostId);
  if (profile) {
    if (typeof profile["enabled"] === "boolean") {
      const enabledLocalSrc = localTaint(`host_profiles.${hostId}.enabled`, sources);
      if (enabledLocalSrc) {
        redactions.push({ field: `host_profiles.${hostId}.enabled`, reason: "local-scope", detail: enabledLocalSrc });
      } else {
        out.enabled = profile["enabled"];
      }
    }
    const pm = profile["models"];
    if (pm && typeof pm === "object" && !Array.isArray(pm)) {
      for (const tier of ["cheap", "mid", "powerful"]) {
        const ov = pm[tier];
        if (typeof ov === "string" && ov.trim()) {
          const dotted = `host_profiles.${hostId}.models.${tier}`;
          const localSrc = localTaint(dotted, sources);
          if (localSrc) {
            redactions.push({ field: dotted, reason: "local-scope", detail: localSrc });
          } else {
            models[tier] = ov.trim();
          }
        }
      }
    }
  }
  if (models.cheap === null && models.mid === null && models.powerful === null) {
    unsupported.push({
      field: "models",
      reason: `no model is mapped for host "${hostId}" (no models.tiers slot and an empty capability-row model set)`
    });
  } else {
    out.models = models;
  }
  if (config.roles && typeof config.roles === "object" && !Array.isArray(config.roles)) {
    if (Object.keys(config.roles).length > 0) {
      out.roles = guardLocal("roles", config.roles, sources, redactions);
    }
  }
  const anyHook = caps.hooks && Object.values(caps.hooks).some(Boolean);
  if (!anyHook) {
    unsupported.push({
      field: "hooks",
      reason: `host "${hostId}" has no native hook event surface; lifecycle steps run as explicit skill invocations`
    });
  }
  if (!caps.skills?.native_skills) {
    unsupported.push({
      field: "skills",
      reason: `host "${hostId}" has no native skill-autoload directory; skills are driven through the Guild skill tree`
    });
  }
  if (unsupported.length > 0) out._unsupported = unsupported;
  if (out.permissions) out.permissions = redactDeep(out.permissions, "permissions", operatorPatterns, redactions);
  if (out.models) out.models = redactDeep(out.models, "models", operatorPatterns, redactions);
  if (out.roles) out.roles = redactDeep(out.roles, "roles", operatorPatterns, redactions);
  if (out._unsupported) out._unsupported = redactDeep(out._unsupported, "_unsupported", operatorPatterns, redactions);
  out._source_version = redactDeep(out._source_version, "_source_version", operatorPatterns, redactions);
  out._rendered_at = redactDeep(out._rendered_at, "_rendered_at", operatorPatterns, redactions);
  if (failMode === "closed" && out._local_guard === "unverified") {
    redactions.push({
      field: "(sources)",
      reason: "local-scope",
      detail: "no sources map supplied \u2014 local-scope guard could not run (fail-closed)"
    });
  }
  if (redactions.length > 0) {
    const sink = [];
    out._redactions = redactDeep(redactions, "_redactions", operatorPatterns, sink);
    if (failMode === "closed") {
      out.ok = false;
      out.blocked = true;
    }
  }
  return out;
}
function guardLocal(blockKey, block, sources, redactions) {
  if (!sources) return block;
  if (isLocalScoped(blockKey, sources)) {
    redactions.push({
      field: blockKey,
      reason: "local-scope",
      detail: sources[blockKey] ?? "local"
    });
    return {};
  }
  const out = {};
  for (const [k, v] of Object.entries(block)) {
    const dotted = `${blockKey}.${k}`;
    const localSrc = localTaint(dotted, sources);
    if (localSrc) {
      redactions.push({ field: dotted, reason: "local-scope", detail: localSrc });
      continue;
    }
    out[k] = v;
  }
  return out;
}
function renderAllHostConfigs(input) {
  const out = {};
  for (const hostId of HOST_IDS) {
    out[hostId] = renderHostConfig(hostId, input);
  }
  return out;
}

// scripts/lib/config-ui-metadata.ts
var DEFAULT_CONFIRMATION_FOR_SAFETY_CLASS = {
  normal: "normal",
  advanced: "advanced",
  dangerous: "danger",
  secret: "strongest",
  security_sensitive: "strongest"
};
var CONFIRMATION_ORDER = Object.freeze([
  "none",
  "normal",
  "advanced",
  "danger",
  "strongest"
]);
var NATIVE_COMPONENT_BY_CONTROL = {
  text: "text_input",
  number: "number_input",
  boolean: "toggle",
  enum: "select",
  multi_select: "multi_select",
  string_array: "string_list_editor",
  object_editor: "object_editor",
  secret_array: "secret_list_editor"
};
var ALL_SCOPES = ["workspace", "project", "local"];
function meta(input) {
  const confirmation = input.confirmation_strength ?? DEFAULT_CONFIRMATION_FOR_SAFETY_CLASS[input.safety_class];
  return {
    group: input.group,
    label: input.label,
    control: input.control,
    scope_support: input.scope_support ?? ALL_SCOPES,
    host_visibility: input.host_visibility ?? "all",
    editability: input.editability ?? (input.safety_class === "secret" ? "replace_only" : "editable"),
    safety_class: input.safety_class,
    confirmation_strength: confirmation,
    native_component_map: input.native_component_map ?? { default: NATIVE_COMPONENT_BY_CONTROL[input.control] },
    deprecated: input.deprecated ?? false
  };
}
var EXPLICIT = {
  // ── Startup / workflow ─────────────────────────────────────────────────
  rigor: meta({ group: "startup", label: "Rigor profile", control: "enum", safety_class: "normal" }),
  review: meta({ group: "startup", label: "Review mode", control: "enum", safety_class: "dangerous" }),
  index: meta({ group: "startup", label: "Index (retired)", control: "enum", safety_class: "normal" }),
  record_status_runs: meta({ group: "startup", label: "Record status runs", control: "boolean", safety_class: "normal" }),
  codex_skip_enforcement: meta({ group: "startup", label: "Codex review skip enforcement", control: "enum", safety_class: "security_sensitive" }),
  agent_mode: meta({ group: "startup", label: "Dispatch backend (agent mode)", control: "enum", safety_class: "advanced" }),
  statusline: meta({ group: "startup", label: "Status-line pane", control: "boolean", safety_class: "normal" }),
  initiative_default: meta({ group: "startup", label: "Default initiative", control: "text", safety_class: "normal" }),
  adversarial_review_provider: meta({ group: "startup", label: "Cross-review provider", control: "text", safety_class: "advanced" }),
  loops: meta({ group: "startup", label: "Active loops (CSV)", control: "text", safety_class: "normal" }),
  loop_cap: meta({ group: "startup", label: "Loop cap", control: "number", safety_class: "normal" }),
  codex_cap: meta({ group: "startup", label: "Codex review round cap", control: "number", safety_class: "normal" }),
  // ── Run and memory lifetimes ───────────────────────────────────────────
  "lifetime.idle_minutes": meta({ group: "startup", label: "Run idle minutes before parking", control: "number", safety_class: "normal" }),
  "lifetime.abandon_days": meta({ group: "startup", label: "Parked run abandon days", control: "number", safety_class: "normal" }),
  "lifetime.archive_days": meta({ group: "startup", label: "Finished run archive days", control: "number", safety_class: "normal" }),
  "lifetime.memory_archive_days": meta({ group: "startup", label: "Memory archive days", control: "number", safety_class: "normal" }),
  "lifetime.memory_delete_days": meta({ group: "startup", label: "Archived memory delete days", control: "number", safety_class: "advanced" }),
  // ── Embeddings (recall.backend: hybrid) ────────────────────────────────
  "embeddings.provider": meta({ group: "knowledge_recall", label: "Embedding provider", control: "enum", safety_class: "advanced" }),
  "embeddings.endpoint": meta({ group: "knowledge_recall", label: "Embedding endpoint URL", control: "text", safety_class: "advanced" }),
  "embeddings.model": meta({ group: "knowledge_recall", label: "Embedding model", control: "text", safety_class: "advanced" }),
  "embeddings.api_key_env": meta({ group: "knowledge_recall", label: "Embedding API key env var", control: "text", safety_class: "advanced" }),
  "embeddings.max_sensitivity": meta({ group: "knowledge_recall", label: "Highest sensitivity sent for embedding", control: "enum", safety_class: "security_sensitive" }),
  "embeddings.consented_destinations": meta({ group: "knowledge_recall", label: "Consented embedding destinations", control: "string_array", safety_class: "security_sensitive" }),
  // ── Team store (remote_store.*) ─────────────────────────────────────────
  "remote_store.provider": meta({ group: "knowledge_recall", label: "Team store provider", control: "enum", safety_class: "advanced" }),
  "remote_store.url": meta({ group: "knowledge_recall", label: "Team store URL", control: "text", safety_class: "advanced" }),
  "remote_store.namespace": meta({ group: "knowledge_recall", label: "Team store namespace", control: "text", safety_class: "advanced" }),
  "remote_store.repo_id": meta({ group: "knowledge_recall", label: "This repo's id in the team store", control: "text", safety_class: "advanced" }),
  "remote_store.user": meta({ group: "knowledge_recall", label: "Team store database role", control: "text", safety_class: "advanced" }),
  "remote_store.credential_env": meta({ group: "knowledge_recall", label: "Team store credential env var", control: "text", safety_class: "advanced" }),
  "remote_store.query_deadline_ms": meta({ group: "knowledge_recall", label: "Team store query deadline (ms)", control: "number", safety_class: "advanced" }),
  "remote_store.retention_seconds": meta({ group: "knowledge_recall", label: "Replaced generation retention (s)", control: "number", safety_class: "advanced" }),
  "remote_store.max_sensitivity": meta({ group: "knowledge_recall", label: "Highest sensitivity uploaded to the team store", control: "enum", safety_class: "security_sensitive" }),
  "remote_store.consented_destinations": meta({ group: "knowledge_recall", label: "Consented team store destinations", control: "string_array", safety_class: "security_sensitive" }),
  // ── Knowledge store query sizes and the hook launcher runtime ──────────
  "knowledge.query_limit": meta({ group: "knowledge_recall", label: "Knowledge query hit limit", control: "number", safety_class: "normal" }),
  "knowledge.intake_limit": meta({ group: "knowledge_recall", label: "Intake block hit limit", control: "number", safety_class: "normal" }),
  "runtime.bun": meta({ group: "startup", label: "Run hooks under Bun", control: "enum", safety_class: "advanced" }),
  // ── Capability localization (S5 — cap-loc-D04/D03) ─────────────────────
  // Not `security_sensitive`: these select WHICH DEFINITIONS RESOLVE, never what a
  // lane may DO (that stays with capability_scope + the permission keys), so
  // isSecuritySensitiveKey correctly matches none of them.
  //
  // resolver_mode is RAISED to `danger` above its `advanced` safety-class floor
  // (raise-only per V9): changing it changes which definitions a project resolves —
  // every lane's roster and skill set shifts under it — so it warrants a stronger
  // confirmation than a normal advanced toggle even though it grants no autonomy.
  "capability.resolver_mode": meta({
    group: "startup",
    label: "Capability resolver mode",
    control: "enum",
    safety_class: "advanced",
    confirmation_strength: "danger"
  }),
  "capability.suggestion_budget": meta({
    group: "startup",
    label: "Capability proposal budget",
    control: "number",
    safety_class: "normal"
  }),
  "capability.starter_roles": meta({
    group: "startup",
    label: "Starter roles",
    control: "string_array",
    safety_class: "normal"
  }),
  "capability.auto_create_policy": meta({
    group: "startup",
    label: "Capability auto-create policy",
    control: "enum",
    safety_class: "normal"
  }),
  // ── Host & roles ───────────────────────────────────────────────────────
  host: meta({ group: "host_roles", label: "Execution host", control: "enum", safety_class: "advanced" }),
  // rf-wi-01 (G1): the sanctioned, schema-registered P1-L10 host-autonomy override
  // (the #54 lane reverted an ad-hoc `security.host_mode` key for bypassing this schema).
  // bypass_all can disable a host's native tool-permission prompt — security_sensitive,
  // matching security.bypass_permissions_policy's classification.
  host_mode: meta({ group: "host_roles", label: "Host autonomy override (host_mode)", control: "enum", safety_class: "security_sensitive" }),
  "roles.host": meta({ group: "host_roles", label: "Host role pin", control: "enum", safety_class: "advanced" }),
  "roles.advisory": meta({ group: "host_roles", label: "Advisory role pin", control: "enum", safety_class: "advanced" }),
  "roles.adversarial": meta({ group: "host_roles", label: "Adversarial role pin", control: "enum", safety_class: "advanced" }),
  host_profiles: meta({ group: "host_roles", label: "Per-host config profiles", control: "object_editor", safety_class: "advanced" }),
  // ── Models & scoring (non-tier) ────────────────────────────────────────
  model_policy: meta({ group: "models", label: "Model routing policy (guild.model_policy.v2)", control: "object_editor", safety_class: "advanced" }),
  "models.enabled": meta({ group: "models", label: "Cost-tiered model scoring", control: "boolean", safety_class: "normal" }),
  "models.scoreWeights.workType": meta({ group: "models", label: "Score weight \u2014 work type", control: "number", safety_class: "advanced" }),
  "models.scoreWeights.blastRadius": meta({ group: "models", label: "Score weight \u2014 blast radius", control: "number", safety_class: "advanced" }),
  "models.scoreWeights.dependsOn": meta({ group: "models", label: "Score weight \u2014 depends-on", control: "number", safety_class: "advanced" }),
  "models.scoreWeights.security": meta({ group: "models", label: "Score weight \u2014 security", control: "number", safety_class: "advanced" }),
  "models.scoreWeights.priorEscalation": meta({ group: "models", label: "Score weight \u2014 prior escalation", control: "number", safety_class: "advanced" }),
  "models.thresholds.mid": meta({ group: "models", label: "Mid-tier threshold", control: "number", safety_class: "advanced" }),
  "models.thresholds.powerful": meta({ group: "models", label: "Powerful-tier threshold", control: "number", safety_class: "advanced" }),
  "models.advisorRounds": meta({ group: "models", label: "Advisor escalation rounds", control: "number", safety_class: "advanced" }),
  "models.escalationMarkers": meta({ group: "models", label: "Escalation marker phrases", control: "string_array", safety_class: "advanced" }),
  "models.structuredOutputRequired": meta({ group: "models", label: "Require structured output", control: "boolean", safety_class: "advanced" }),
  "models.cacheTTL.coordinator": meta({ group: "models", label: "Coordinator cache TTL", control: "enum", safety_class: "advanced" }),
  "models.cacheTTL.leaf": meta({ group: "models", label: "Leaf cache TTL", control: "enum", safety_class: "advanced" }),
  "models.shortOutputThreshold": meta({ group: "models", label: "Short-output thresholds", control: "object_editor", safety_class: "advanced" }),
  // ── Knowledge / recall / indexing ──────────────────────────────────────
  "models.recallBeforeRead": meta({ group: "knowledge_recall", label: "Recall before read", control: "boolean", safety_class: "normal" }),
  "models.recallScoreThreshold": meta({ group: "knowledge_recall", label: "Recall score threshold", control: "number", safety_class: "normal" }),
  "models.importanceGate": meta({ group: "knowledge_recall", label: "Importance gate", control: "number", safety_class: "advanced" }),
  "models.compositeRecall": meta({ group: "knowledge_recall", label: "Composite recall scoring", control: "boolean", safety_class: "advanced" }),
  "models.importanceAtIngest": meta({ group: "knowledge_recall", label: "Importance-at-ingest scorer", control: "boolean", safety_class: "advanced" }),
  "models.ingestSimilarityGate": meta({ group: "knowledge_recall", label: "Ingest similarity gate", control: "number", safety_class: "advanced" }),
  "models.knowledge.maxDepth": meta({ group: "knowledge_recall", label: "Knowledge graph max depth", control: "number", safety_class: "advanced" }),
  "models.knowledge.maxBranching": meta({ group: "knowledge_recall", label: "Knowledge graph max branching", control: "number", safety_class: "advanced" }),
  "models.knowledge.minTopicImportance": meta({ group: "knowledge_recall", label: "Min topic importance", control: "number", safety_class: "advanced" }),
  "models.knowledge.relMinConf": meta({ group: "knowledge_recall", label: "Relationship min confidence", control: "number", safety_class: "advanced" }),
  "models.knowledge.maxFiles": meta({ group: "knowledge_recall", label: "Knowledge scan max files", control: "number", safety_class: "advanced" }),
  "models.knowledge.maxTokens": meta({ group: "knowledge_recall", label: "Knowledge scan max tokens", control: "number", safety_class: "advanced" }),
  "models.knowledge.batchSize": meta({ group: "knowledge_recall", label: "Knowledge batch size", control: "number", safety_class: "advanced" }),
  // ── Team & gates ───────────────────────────────────────────────────────
  auto_approve: meta({ group: "team_gates", label: "Auto-approve phases", control: "multi_select", safety_class: "security_sensitive" }),
  "defaults.auto_learn": meta({ group: "team_gates", label: "Auto-learn on init", control: "boolean", safety_class: "normal" }),
  "defaults.adversarial": meta({ group: "team_gates", label: "Adversarial review", control: "enum", safety_class: "dangerous" }),
  "defaults.team.size": meta({ group: "team_gates", label: "Team size cap", control: "number", safety_class: "normal" }),
  "defaults.team.always_include": meta({ group: "team_gates", label: "Always-include specialists", control: "string_array", safety_class: "normal" }),
  "defaults.review_workflow": meta({ group: "team_gates", label: "Review workflow", control: "enum", safety_class: "advanced" }),
  "defaults.skill_policy": meta({ group: "team_gates", label: "Skill policy", control: "enum", safety_class: "advanced" }),
  "defaults.gates.auto_approve": meta({ group: "team_gates", label: "Gate auto-approve list", control: "multi_select", safety_class: "security_sensitive" }),
  // L3 RAISED advanced→security_sensitive: a tool allow-list is a permission grant (what an agent may invoke).
  "defaults.allowed_tools": meta({ group: "team_gates", label: "Allowed tools", control: "string_array", safety_class: "security_sensitive" }),
  // ── Wiki / quality / reporting ─────────────────────────────────────────
  "defaults.wiki.share_mode": meta({ group: "wiki_quality", label: "Wiki share mode", control: "enum", safety_class: "normal" }),
  "defaults.wiki.autopromote": meta({ group: "wiki_quality", label: "Wiki autopromote", control: "boolean", safety_class: "advanced" }),
  "defaults.quality.budget.per_class_minutes": meta({ group: "wiki_quality", label: "Quality budget \u2014 per class (min)", control: "number", safety_class: "normal" }),
  "defaults.quality.budget.total_minutes": meta({ group: "wiki_quality", label: "Quality budget \u2014 total (min)", control: "number", safety_class: "normal" }),
  "defaults.reporting": meta({ group: "wiki_quality", label: "Reporting verbosity", control: "enum", safety_class: "normal" }),
  // ── Indexing thresholds (defaults.index.*) ─────────────────────────────
  "defaults.index.enabled": meta({ group: "indexing", label: "Index enabled (retired)", control: "boolean", safety_class: "normal" }),
  "defaults.index.kg_node_threshold": meta({ group: "indexing", label: "Index \u2014 KG node threshold", control: "number", safety_class: "advanced" }),
  "defaults.index.kg_size_threshold_mb": meta({ group: "indexing", label: "Index \u2014 KG size threshold (MB)", control: "number", safety_class: "advanced" }),
  "defaults.index.links_edge_threshold": meta({ group: "indexing", label: "Index \u2014 links edge threshold", control: "number", safety_class: "advanced" }),
  "defaults.index.runs_threshold": meta({ group: "indexing", label: "Index \u2014 runs threshold", control: "number", safety_class: "advanced" }),
  "defaults.index.wiki_file_threshold": meta({ group: "indexing", label: "Index \u2014 wiki file threshold", control: "number", safety_class: "advanced" }),
  // ── Cross-host & runtime ───────────────────────────────────────────────
  "defaults.cross_host.enabled": meta({ group: "cross_host_runtime", label: "Cross-host dispatch enabled", control: "boolean", safety_class: "security_sensitive" }),
  "defaults.cross_host.hosts": meta({ group: "cross_host_runtime", label: "Cross-host endpoints", control: "object_editor", safety_class: "security_sensitive" }),
  "defaults.cross_host.fallback_to_claude": meta({ group: "cross_host_runtime", label: "Cross-host fallback to Claude", control: "boolean", safety_class: "security_sensitive" }),
  "defaults.retry.max_attempts": meta({ group: "cross_host_runtime", label: "Lane retry max attempts", control: "number", safety_class: "advanced" }),
  "defaults.retry.backoff": meta({ group: "cross_host_runtime", label: "Lane retry backoff", control: "enum", safety_class: "advanced" }),
  "defaults.resume.enabled": meta({ group: "cross_host_runtime", label: "Run resume enabled", control: "boolean", safety_class: "normal" }),
  "defaults.heartbeat_timeout_ms": meta({ group: "cross_host_runtime", label: "Heartbeat timeout (ms)", control: "number", safety_class: "advanced" }),
  "defaults.capability_manifest_ttl_s": meta({ group: "cross_host_runtime", label: "Capability manifest TTL (s)", control: "number", safety_class: "advanced" }),
  "defaults.update.mode": meta({ group: "cross_host_runtime", label: "Update check mode (auto|notify|off)", control: "enum", safety_class: "normal" }),
  "defaults.update.cadence_hours": meta({ group: "cross_host_runtime", label: "Update check cadence (hours)", control: "number", safety_class: "advanced" }),
  // ── Lifecycle guards (rf-wi-01 / G1) — advisory nags, no security impact ───
  "defaults.lean_lead.enabled": meta({ group: "lifecycle_guards", label: "Lean-lead inline-shortcut advisory", control: "boolean", safety_class: "normal" }),
  "defaults.lean_lead.hands_on_edit_threshold": meta({ group: "lifecycle_guards", label: "Lean-lead edit threshold", control: "number", safety_class: "normal" }),
  "defaults.lifecycle_gate.enabled": meta({ group: "lifecycle_guards", label: "Lifecycle-gate ad-hoc-activity advisory", control: "boolean", safety_class: "normal" }),
  "defaults.lifecycle_gate.adhoc_activity_threshold": meta({ group: "lifecycle_guards", label: "Lifecycle-gate activity threshold", control: "number", safety_class: "normal" }),
  // #93 — the #56 backend-degradation guard's STRICT rung. `security_sensitive`
  // (codex-review round-2 P1): the first cut called this `advanced` on the grounds
  // that turning it ON only adds denies — but that reads one direction only.
  // Turning it OFF removes a PreToolUse permission denial, so it belongs with the
  // enforcement keys, and `isSecuritySensitiveKey` must agree (V9 asserts the two
  // stay in lockstep, and the class is what makes `reconcile repair` security-hold
  // a malformed value instead of silently resolving the guard off).
  "defaults.dispatch.block_unmarked_lanes": meta({ group: "lifecycle_guards", label: "Block unmarked lane dispatches (strict)", control: "boolean", safety_class: "security_sensitive" }),
  // ── Safety / platform ──────────────────────────────────────────────────
  "security.bypass_permissions_policy": meta({ group: "safety_platform", label: "Bypass-permissions policy", control: "enum", safety_class: "security_sensitive" }),
  "secrets_policy.env_allowlist": meta({ group: "safety_platform", label: "Env var allow-list", control: "string_array", safety_class: "security_sensitive" }),
  "secrets_policy.redaction_patterns": meta({ group: "safety_platform", label: "Redaction patterns", control: "secret_array", safety_class: "secret" }),
  "secrets_policy.fail_mode_durable": meta({ group: "safety_platform", label: "Secrets fail-mode (durable)", control: "enum", safety_class: "security_sensitive" }),
  "secrets_policy.fail_mode_telemetry": meta({ group: "safety_platform", label: "Secrets fail-mode (telemetry)", control: "enum", safety_class: "security_sensitive" }),
  "mcp.tool_description_hashes": meta({ group: "safety_platform", label: "MCP tool-description trust hashes", control: "object_editor", safety_class: "security_sensitive" }),
  // L3 RAISED advanced→security_sensitive: spec line 162 — all mcp.* keys require strongest confirmation
  // (MCP transport/bridge governs what external servers/executables may connect).
  "mcp.stdio_available": meta({ group: "safety_platform", label: "MCP stdio transport", control: "boolean", safety_class: "security_sensitive" }),
  "mcp.http_available": meta({ group: "safety_platform", label: "MCP HTTP transport", control: "boolean", safety_class: "security_sensitive" }),
  // bridge_package selects an executable bridge — a code-execution surface.
  "mcp.bridge_package": meta({ group: "safety_platform", label: "MCP bridge package", control: "text", safety_class: "security_sensitive" }),
  // ── Workspace topology ─────────────────────────────────────────────────
  // workspace.mode is detection-only: it persists only to the current root/project
  // and local scopes, never as an inherited workspace write from a child (spec line 162).
  "workspace.mode": meta({
    group: "workspace",
    label: "Workspace mode (detection)",
    control: "enum",
    safety_class: "advanced",
    scope_support: ["project", "local"]
  })
};
var TIER_MATRIX = {};
for (const spec of CONFIG_SCHEMA) {
  if (!spec.key.startsWith("models.tiers.")) continue;
  const parts = spec.key.split(".");
  const tier = parts[2];
  const host = parts.slice(3).join(".");
  TIER_MATRIX[spec.key] = meta({
    group: "models",
    label: `Model \u2014 ${tier} tier \xB7 ${host}`,
    control: "text",
    safety_class: "advanced"
  });
}
var CONFIG_UI_METADATA = {
  ...EXPLICIT,
  ...TIER_MATRIX
};
function getUiMeta(key) {
  return CONFIG_UI_METADATA[key];
}

// scripts/lib/host-open-preflight.ts
init_config2();

// scripts/lib/config-ui-surface.ts
init_host_registry_schema2();
var CONFIG_UI_GROUP_ORDER = Object.freeze([
  "startup",
  "host_roles",
  "models",
  "knowledge_recall",
  "team_gates",
  "wiki_quality",
  "indexing",
  "cross_host_runtime",
  // rf-wi-01 (G1): defaults.lean_lead.* + defaults.lifecycle_gate.* — session/run
  // hygiene advisories, no security impact (see config-ui-metadata.ts).
  // #93 adds defaults.dispatch.block_unmarked_lanes here too: same family of
  // run-hygiene guards, the only one that can BLOCK rather than merely advise.
  "lifecycle_guards",
  "safety_platform",
  "workspace"
]);
var SCHEMA_KEY_ORDER = CONFIG_SCHEMA.map((s) => s.key);
var SCHEMA_KEY_INDEX = new Map(
  SCHEMA_KEY_ORDER.map((k, i) => [k, i])
);
var SECRET_MASK = "\u2039redacted \u2014 replace-only\u203A";
function getByPath3(config, dottedKey) {
  try {
    const parts = dottedKey.split(".");
    let cursor = config;
    for (const part of parts) {
      if (cursor === null || typeof cursor !== "object" || Array.isArray(cursor)) {
        return void 0;
      }
      cursor = cursor[part];
    }
    return cursor;
  } catch {
    return void 0;
  }
}
function sourceForKey(dottedKey, sources) {
  if (!sources) return "builtin";
  const parts = dottedKey.split(".");
  for (let i = parts.length; i >= 1; i--) {
    const prefix = parts.slice(0, i).join(".");
    const src = sources[prefix];
    if (src) return src;
  }
  return "builtin";
}
var UNRENDERABLE_VALUE = "(unrenderable)";
function displayValue(v) {
  if (v === void 0) return "(unset)";
  if (v === null) return "null";
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    try {
      const json = JSON.stringify(v);
      return json === void 0 ? UNRENDERABLE_VALUE : json;
    } catch {
      return UNRENDERABLE_VALUE;
    }
  }
  try {
    return String(v);
  } catch {
    return UNRENDERABLE_VALUE;
  }
}
var UNRENDERABLE_ERROR = "(unrenderable error)";
function safeErrorMessage(e) {
  try {
    if (e instanceof Error) {
      const m = e.message;
      if (typeof m === "string") return m;
    }
    return String(e);
  } catch {
    return UNRENDERABLE_ERROR;
  }
}
function visibleToHost(meta2, host) {
  if (meta2.host_visibility === "all") return true;
  return meta2.host_visibility.includes(host);
}
function nativeComponentFor(meta2, host) {
  return meta2.native_component_map[host] ?? meta2.native_component_map["default"] ?? meta2.control;
}
function buildKeyView(key, meta2, host, config, sources) {
  const raw = getByPath3(config, key);
  const unset = raw === void 0;
  const redacted = meta2.editability === "replace_only" || meta2.safety_class === "secret";
  const value = redacted ? SECRET_MASK : displayValue(raw);
  return {
    key,
    group: meta2.group,
    label: meta2.label,
    control: meta2.control,
    scope_support: meta2.scope_support,
    host_visibility: meta2.host_visibility,
    editability: meta2.editability,
    safety_class: meta2.safety_class,
    confirmation_strength: meta2.confirmation_strength,
    native_component: nativeComponentFor(meta2, host),
    deprecated: meta2.deprecated,
    value,
    redacted,
    source: sourceForKey(key, sources),
    unset
  };
}
function buildHostConfigUiSurface(input) {
  let hostId = "unknown";
  let renderedAt = "";
  try {
    if (input != null) {
      if (typeof input.host === "string") hostId = input.host;
      if (typeof input.renderedAt === "string") renderedAt = input.renderedAt;
    }
  } catch {
  }
  try {
    return buildHostConfigUiSurfaceUnsafe(input);
  } catch (e) {
    const row = HOST_REGISTRY_ROWS[hostId];
    return {
      schema_version: "guild.host_config_ui.v1",
      host_id: hostId,
      family: row?.family ?? "unknown",
      surface_kind: row?.surface_kind ?? "app",
      provenance: row?.provenance ?? "inferred",
      blocked: false,
      advisory: "ready",
      groups: [],
      key_count: 0,
      native_render: null,
      render_error: safeErrorMessage(e),
      _rendered_at: renderedAt
    };
  }
}
function buildHostConfigUiSurfaceUnsafe(input) {
  const { host, config, sources, permissions, renderedAt } = input;
  const registryRow = HOST_REGISTRY_ROWS[host];
  if (!CLI_NATIVE_HOSTS.has(host)) {
    return {
      schema_version: "guild.host_config_ui.v1",
      host_id: host,
      family: registryRow?.family ?? "unknown",
      surface_kind: registryRow?.surface_kind ?? "app",
      provenance: registryRow?.provenance ?? "inferred",
      blocked: true,
      advisory: "host_unsupported",
      groups: [],
      key_count: 0,
      native_render: null,
      _rendered_at: renderedAt
    };
  }
  const byGroup = /* @__PURE__ */ new Map();
  for (const [key, meta2] of Object.entries(CONFIG_UI_METADATA)) {
    if (input.groupFilter && meta2.group !== input.groupFilter) continue;
    if (!visibleToHost(meta2, host)) continue;
    const view = buildKeyView(key, meta2, host, config, sources);
    const bucket = byGroup.get(meta2.group);
    if (bucket) bucket.push(view);
    else byGroup.set(meta2.group, [view]);
  }
  const orderedGroupNames = [
    ...CONFIG_UI_GROUP_ORDER.filter((g) => byGroup.has(g)),
    ...[...byGroup.keys()].filter((g) => !CONFIG_UI_GROUP_ORDER.includes(g)).sort()
  ];
  const groups = [];
  let keyCount = 0;
  for (const g of orderedGroupNames) {
    const rows = (byGroup.get(g) ?? []).sort(
      (a, b) => (SCHEMA_KEY_INDEX.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (SCHEMA_KEY_INDEX.get(b.key) ?? Number.MAX_SAFE_INTEGER)
    );
    keyCount += rows.length;
    groups.push({ group: g, keys: rows });
  }
  let native_render;
  let render_error;
  try {
    native_render = renderHostConfig(host, {
      config,
      permissions,
      sources,
      options: {
        renderedAt,
        sourceVersion: input.renderOptions?.sourceVersion,
        redactionPatterns: input.renderOptions?.redactionPatterns,
        failMode: input.renderOptions?.failMode
      }
    });
  } catch (e) {
    native_render = null;
    render_error = safeErrorMessage(e);
  }
  return {
    schema_version: "guild.host_config_ui.v1",
    host_id: host,
    family: registryRow.family,
    surface_kind: registryRow.surface_kind,
    provenance: registryRow.provenance,
    blocked: false,
    advisory: "ready",
    groups,
    key_count: keyCount,
    native_render,
    ...render_error !== void 0 ? { render_error } : {},
    _rendered_at: renderedAt
  };
}
function confirmationRank(c) {
  return CONFIRMATION_ORDER.indexOf(c);
}
var IMPLICITLY_CONFIRMED = /* @__PURE__ */ new Set([
  "none",
  "normal"
]);
function planConfigUiEdit(input) {
  const { key, scope, providedConfirmation } = input;
  const meta2 = getUiMeta(key);
  if (!meta2) {
    return {
      ok: false,
      key,
      scope,
      required_confirmation: "normal",
      confirmation_required: false,
      confirmation_satisfied: false,
      editability: "editable",
      safety_class: "normal",
      reason: `unknown config key "${key}" \u2014 not in the CONFIG_UI_METADATA table`
    };
  }
  const required = meta2.confirmation_strength;
  const confirmationRequired = !IMPLICITLY_CONFIRMED.has(required);
  if (!meta2.scope_support.includes(scope)) {
    return {
      ok: false,
      key,
      scope,
      required_confirmation: required,
      confirmation_required: confirmationRequired,
      confirmation_satisfied: false,
      editability: meta2.editability,
      safety_class: meta2.safety_class,
      reason: `scope "${scope}" is not supported for "${key}" \u2014 valid scopes: ${meta2.scope_support.join(", ")}`
    };
  }
  let confirmationSatisfied;
  if (!confirmationRequired) {
    confirmationSatisfied = true;
  } else {
    confirmationSatisfied = providedConfirmation !== void 0 && confirmationRank(providedConfirmation) >= confirmationRank(required);
  }
  const reason = confirmationRequired && !confirmationSatisfied ? `key "${key}" (${meta2.safety_class}) requires a "${required}" confirmation \u2014 re-run with --confirm ${required}` : void 0;
  return {
    ok: confirmationSatisfied,
    key,
    scope,
    required_confirmation: required,
    confirmation_required: confirmationRequired,
    confirmation_satisfied: confirmationSatisfied,
    editability: meta2.editability,
    safety_class: meta2.safety_class,
    reason
  };
}
function parseConfirmation(token) {
  if (token === void 0) return void 0;
  return CONFIRMATION_ORDER.includes(token) ? token : void 0;
}

// scripts/config-cmd.ts
init_config2();
init_config2();
init_config2();
init_ensure_storage_layout();
var crypto5 = __toESM(require("node:crypto"));
init_storage();
var SCALAR_TIER1_KEYS = /* @__PURE__ */ new Set([
  "rigor",
  "auto_approve",
  "review",
  "host",
  "host_mode",
  // rf-wi-01 (G1): nullable P1-L10 host-autonomy override
  "initiative_default",
  "index",
  "record_status_runs",
  "codex_skip_enforcement",
  "agent_mode",
  "statusline",
  // R-009: bool — status-line pane enable
  "adversarial_review_provider",
  // R-008: open string — any provider-id
  "loops",
  "loop_cap",
  "codex_cap"
]);
var TIER1_KEYS = /* @__PURE__ */ new Set([
  ...SCALAR_TIER1_KEYS,
  "workspace",
  "models",
  "security",
  "secrets_policy",
  "mcp",
  "defaults",
  // T5 dynamic-host-model-routing: guild.model_policy.v2 (object; null = unset)
  "model_policy",
  // LW1-6 schema extension (SC-W1-7/W1-8): the per-run role pins + per-host render
  // overrides. They live in DEFAULTS, are written by `config role` AND materialized by
  // `reconcile sync`/`config init`, and resolved by the resolver — so the closed key-set
  // (config set + validate --effective top-level sweep) MUST accept them, else
  // `validate --effective` would reject the very keys `config role`/`config init` write
  // (Codex G-lane MUST-FIX). Their CONTENT is validated by validateRoles/validateHostProfiles.
  "roles",
  "host_profiles",
  // S5 (cap-loc-D04): the capability-localization policy block. Same reasoning as
  // roles/host_profiles above — it lives in DEFAULTS and is materialized by
  // `reconcile sync`/`config init`, so the closed key set MUST accept it or
  // `validate --effective` would reject keys config init itself writes. CONTENT is
  // validated by validateCapability (config-cli.ts).
  "capability",
  // Run and memory lifetimes: in DEFAULTS and written by `config init`; a missing
  // or invalid value reads its default (src/domains/config/lifetime-policy.ts).
  "lifetime",
  // Hybrid-recall embedder and egress consent (src/domains/config/embeddings-policy.ts).
  "embeddings",
  // Team store and its egress consent (src/domains/config/remote-store-policy.ts).
  "remote_store",
  // Knowledge store query sizes (src/domains/config/knowledge-policy.ts).
  "knowledge",
  // Hook launcher runtime, read by hooks/guild-hook.sh (src/domains/config/runtime-policy.ts).
  "runtime"
]);
var ROLE_ALIASES = /* @__PURE__ */ new Set(["host", "advisory", "adversarial"]);
var KNOWN_HOST_IDS4 = new Set(HOST_IDS);
var HOST_MODES_SET = /* @__PURE__ */ new Set(["read_only", "ask", "accept_edits", "auto", "bypass_all"]);
var HP_ENABLED_RE = /^host_profiles\.[^.]+\.enabled$/;
var WORKSPACE_KEYS = /* @__PURE__ */ new Set(["mode"]);
var MODELS_KEYS = /* @__PURE__ */ new Set([
  "enabled",
  "tiers",
  "scoreWeights",
  "thresholds",
  "advisorRounds",
  "escalationMarkers",
  "recallBeforeRead",
  "recallScoreThreshold",
  "structuredOutputRequired",
  "cacheTTL",
  "importanceGate",
  "compositeRecall",
  "importanceAtIngest",
  "ingestSimilarityGate",
  "shortOutputThreshold",
  // L5 (V12): models.knowledge.* is a CONFIG_SCHEMA + CONFIG_UI_METADATA key block the
  // resolver already round-trips (settings-reader VALID_MODELS_KEYS) — it MUST be writable
  // via `config set` / `config ui set` too, else the knowledge-tier knobs are uneditable.
  "knowledge"
]);
var MODELS_TIERS_KEYS = /* @__PURE__ */ new Set(["cheap", "mid", "powerful"]);
var MODELS_THRESHOLDS_KEYS = /* @__PURE__ */ new Set(["mid", "powerful"]);
var MODELS_CACHETL_KEYS = /* @__PURE__ */ new Set(["coordinator", "leaf"]);
var MODELS_KNOWLEDGE_KEYS = /* @__PURE__ */ new Set([
  "maxDepth",
  "maxBranching",
  "minTopicImportance",
  "relMinConf",
  "maxFiles",
  "maxTokens",
  "batchSize"
]);
var SECURITY_KEYS = /* @__PURE__ */ new Set(["bypass_permissions_policy"]);
var SECRETS_POLICY_KEYS = /* @__PURE__ */ new Set([
  "env_allowlist",
  "redaction_patterns",
  "fail_mode_durable",
  "fail_mode_telemetry"
]);
var MCP_KEYS = /* @__PURE__ */ new Set([
  "tool_description_hashes",
  "stdio_available",
  // R-019: bool — MCP stdio transport available
  "http_available",
  // R-019: bool — MCP HTTP transport available
  "bridge_package"
  // R-019: string|null — MCP bridge package name
]);
var CAPABILITY_KEYS = /* @__PURE__ */ new Set([
  "resolver_mode",
  "suggestion_budget",
  "starter_roles",
  "auto_create_policy"
]);
var DEFAULTS_ALLOWED_KEYS3 = /* @__PURE__ */ new Set([
  "auto_learn",
  "adversarial",
  "team",
  "review_workflow",
  "skill_policy",
  "gates",
  "wiki",
  "quality",
  "reporting",
  "index",
  "cross_host",
  "retry",
  // R-016
  "resume",
  // R-016
  "heartbeat_timeout_ms",
  // R-017
  "capability_manifest_ttl_s",
  // R-018
  "allowed_tools",
  // R-020
  "update",
  // plugin-update-lifecycle AC-6
  "lean_lead",
  // rf-wi-01 (G1)
  "lifecycle_gate",
  // rf-wi-01 (G1)
  "dispatch"
  // #93
]);
var DEFAULTS_DISPATCH_KEYS = /* @__PURE__ */ new Set(["block_unmarked_lanes"]);
var DEFAULTS_LEAN_LEAD_KEYS = /* @__PURE__ */ new Set(["enabled", "hands_on_edit_threshold"]);
var DEFAULTS_LIFECYCLE_GATE_KEYS = /* @__PURE__ */ new Set(["enabled", "adhoc_activity_threshold"]);
var DEFAULTS_TEAM_KEYS = /* @__PURE__ */ new Set(["size", "always_include"]);
var DEFAULTS_GATES_KEYS = /* @__PURE__ */ new Set(["auto_approve"]);
var DEFAULTS_WIKI_KEYS = /* @__PURE__ */ new Set(["share_mode", "autopromote"]);
var DEFAULTS_QUALITY_KEYS = /* @__PURE__ */ new Set(["budget"]);
var DEFAULTS_QUALITY_BUDGET_KEYS = /* @__PURE__ */ new Set(["per_class_minutes", "total_minutes"]);
var DEFAULTS_INDEX_KEYS = /* @__PURE__ */ new Set([
  "enabled",
  "kg_node_threshold",
  "kg_size_threshold_mb",
  "links_edge_threshold",
  "runs_threshold",
  "wiki_file_threshold"
]);
var DEFAULTS_CROSS_HOST_KEYS = /* @__PURE__ */ new Set(["enabled", "hosts", "fallback_to_claude"]);
var DEFAULTS_RETRY_KEYS = /* @__PURE__ */ new Set(["max_attempts", "backoff"]);
var DEFAULTS_RESUME_KEYS = /* @__PURE__ */ new Set(["enabled"]);
function validateKeyPath(keyPath) {
  const parts = keyPath.split(".");
  for (const part of parts) {
    if (PROTO_POISON_KEYS.has(part)) {
      return `key "${keyPath}" contains a dangerous prototype key segment \u2014 rejected`;
    }
  }
  const top = parts[0];
  if (!TIER1_KEYS.has(top)) {
    return `unknown key "${keyPath}" \u2014 not in the closed key set. Known top-level keys: ${[...TIER1_KEYS].join(", ")}`;
  }
  if (SCALAR_TIER1_KEYS.has(top)) {
    if (parts.length > 1) {
      return `"${top}" is a scalar key \u2014 sub-key paths are not allowed (got "${keyPath}")`;
    }
    return null;
  }
  if (parts.length === 1) return null;
  const seg1 = parts[1];
  if (top === "workspace") {
    if (!WORKSPACE_KEYS.has(seg1)) {
      return `unknown workspace key "${seg1}" (closed key set \u2014 only: ${[...WORKSPACE_KEYS].join(", ")})`;
    }
    if (parts.length > 2) {
      return `key path "${keyPath}" is too deep \u2014 workspace.mode is a scalar`;
    }
    return null;
  }
  if (top === "models") {
    if (!MODELS_KEYS.has(seg1)) {
      return `unknown models key "${seg1}" (closed key set \u2014 valid: ${[...MODELS_KEYS].join(", ")})`;
    }
    if (parts.length > 2) {
      const seg2 = parts[2];
      if (seg1 === "tiers") {
        if (!MODELS_TIERS_KEYS.has(seg2)) {
          return `unknown models.tiers key "${seg2}" (valid: cheap|mid|powerful)`;
        }
      } else if (seg1 === "thresholds") {
        if (!MODELS_THRESHOLDS_KEYS.has(seg2)) {
          return `unknown models.thresholds key "${seg2}" \u2014 only mid and powerful are valid`;
        }
      } else if (seg1 === "cacheTTL") {
        if (!MODELS_CACHETL_KEYS.has(seg2)) {
          return `unknown models.cacheTTL key "${seg2}" (valid: coordinator|leaf)`;
        }
      } else if (seg1 === "knowledge") {
        if (!MODELS_KNOWLEDGE_KEYS.has(seg2)) {
          return `unknown models.knowledge key "${seg2}" (valid: ${[...MODELS_KNOWLEDGE_KEYS].join("|")})`;
        }
        if (parts.length > 3) {
          return `models.knowledge.${seg2} is a scalar \u2014 "${keyPath}" has an invalid deeper path`;
        }
      }
    }
    return null;
  }
  if (top === "security") {
    if (!SECURITY_KEYS.has(seg1)) {
      return `unknown security key "${seg1}" (closed key set \u2014 only: ${[...SECURITY_KEYS].join(", ")})`;
    }
    return null;
  }
  if (top === "secrets_policy") {
    if (!SECRETS_POLICY_KEYS.has(seg1)) {
      return `unknown secrets_policy key "${seg1}" (closed key set \u2014 valid: ${[...SECRETS_POLICY_KEYS].join(", ")})`;
    }
    return null;
  }
  if (top === "mcp") {
    if (!MCP_KEYS.has(seg1)) {
      return `unknown mcp key "${seg1}" (closed key set \u2014 only: ${[...MCP_KEYS].join(", ")})`;
    }
    return null;
  }
  if (top === "capability") {
    if (!CAPABILITY_KEYS.has(seg1)) {
      return `unknown capability key "${seg1}" (closed key set \u2014 only: ${[...CAPABILITY_KEYS].join(", ")})`;
    }
    if (parts.length > 2) {
      return `key path "${keyPath}" is too deep \u2014 capability.${seg1} is a scalar or flat array`;
    }
    return null;
  }
  if (top === "roles") {
    if (!ROLE_ALIASES.has(seg1)) {
      return `unknown roles key "${seg1}" (closed key set \u2014 only host, advisory, adversarial)`;
    }
    if (parts.length > 2) {
      return `key path "${keyPath}" is too deep \u2014 roles.${seg1} is a scalar (host_id or null)`;
    }
    return null;
  }
  if (top === "host_profiles") {
    if (!normalizeHostId(seg1)) {
      return `unknown host_profiles host_id "${seg1}" (closed key set \u2014 valid: ${[...KNOWN_HOST_IDS4].join("|")})`;
    }
    return null;
  }
  if (top === "defaults") {
    if (!DEFAULTS_ALLOWED_KEYS3.has(seg1)) {
      return `unknown defaults key "${seg1}" (closed key set). Known defaults.* keys: ${[...DEFAULTS_ALLOWED_KEYS3].join(", ")}`;
    }
    if (parts.length <= 2) return null;
    const seg2 = parts[2];
    if (seg1 === "team") {
      if (!DEFAULTS_TEAM_KEYS.has(seg2)) {
        return `unknown defaults.team key "${seg2}" (valid: ${[...DEFAULTS_TEAM_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "gates") {
      if (!DEFAULTS_GATES_KEYS.has(seg2)) {
        return `unknown defaults.gates key "${seg2}" (valid: ${[...DEFAULTS_GATES_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "wiki") {
      if (!DEFAULTS_WIKI_KEYS.has(seg2)) {
        return `unknown defaults.wiki key "${seg2}" (valid: ${[...DEFAULTS_WIKI_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "quality") {
      if (!DEFAULTS_QUALITY_KEYS.has(seg2)) {
        return `unknown defaults.quality key "${seg2}" (valid: ${[...DEFAULTS_QUALITY_KEYS].join(", ")})`;
      }
      if (parts.length > 3) {
        const seg3 = parts[3];
        if (!DEFAULTS_QUALITY_BUDGET_KEYS.has(seg3)) {
          return `unknown defaults.quality.budget key "${seg3}" (valid: ${[...DEFAULTS_QUALITY_BUDGET_KEYS].join(", ")})`;
        }
      }
      return null;
    }
    if (seg1 === "index") {
      if (!DEFAULTS_INDEX_KEYS.has(seg2)) {
        return `unknown defaults.index key "${seg2}" (valid: ${[...DEFAULTS_INDEX_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "cross_host") {
      if (!DEFAULTS_CROSS_HOST_KEYS.has(seg2)) {
        return `unknown defaults.cross_host key "${seg2}" (valid: ${[...DEFAULTS_CROSS_HOST_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "retry") {
      if (!DEFAULTS_RETRY_KEYS.has(seg2)) {
        return `unknown defaults.retry key "${seg2}" (valid: ${[...DEFAULTS_RETRY_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "resume") {
      if (!DEFAULTS_RESUME_KEYS.has(seg2)) {
        return `unknown defaults.resume key "${seg2}" (valid: ${[...DEFAULTS_RESUME_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "lean_lead") {
      if (!DEFAULTS_LEAN_LEAD_KEYS.has(seg2)) {
        return `unknown defaults.lean_lead key "${seg2}" (valid: ${[...DEFAULTS_LEAN_LEAD_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "lifecycle_gate") {
      if (!DEFAULTS_LIFECYCLE_GATE_KEYS.has(seg2)) {
        return `unknown defaults.lifecycle_gate key "${seg2}" (valid: ${[...DEFAULTS_LIFECYCLE_GATE_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "dispatch") {
      if (!DEFAULTS_DISPATCH_KEYS.has(seg2)) {
        return `unknown defaults.dispatch key "${seg2}" (valid: ${[...DEFAULTS_DISPATCH_KEYS].join(", ")})`;
      }
      return null;
    }
    if (seg1 === "update") {
      if (parts.length > 2 && seg2 !== "mode" && seg2 !== "cadence_hours") {
        return `unknown defaults.update key "${seg2}" (valid: mode, cadence_hours)`;
      }
      return null;
    }
    if (seg1 === "heartbeat_timeout_ms" || seg1 === "capability_manifest_ttl_s" || seg1 === "allowed_tools") {
      if (parts.length > 2) {
        return `"defaults.${seg1}" is a scalar/list key \u2014 sub-key paths are not allowed`;
      }
      return null;
    }
    return null;
  }
  return null;
}
var BOOLEAN_PATHS = /* @__PURE__ */ new Set([
  "record_status_runs",
  "defaults.auto_learn",
  "defaults.wiki.autopromote",
  "defaults.cross_host.enabled",
  "statusline",
  // R-009
  "defaults.cross_host.fallback_to_claude",
  // R-015
  "defaults.index.enabled",
  "defaults.resume.enabled",
  // R-016
  "mcp.stdio_available",
  // R-019
  "mcp.http_available",
  // R-019
  "models.enabled",
  "models.recallBeforeRead",
  "models.structuredOutputRequired",
  "models.compositeRecall",
  // boolean control in CONFIG_UI_METADATA — was uncoerced (persisted a string the resolver rejects)
  "models.importanceAtIngest",
  "defaults.lean_lead.enabled",
  // rf-wi-01 (G1)
  "defaults.lifecycle_gate.enabled",
  // rf-wi-01 (G1)
  // #93: without this, `config set defaults.dispatch.block_unmarked_lanes true`
  // persists the STRING "true", which the resolver then drops as a non-boolean —
  // the operator would see a written setting that never reaches the guard.
  "defaults.dispatch.block_unmarked_lanes"
]);
var INTEGER_PATHS = /* @__PURE__ */ new Set([
  "loop_cap",
  "codex_cap",
  "defaults.team.size",
  "defaults.quality.budget.per_class_minutes",
  "defaults.quality.budget.total_minutes",
  "defaults.index.kg_node_threshold",
  "defaults.index.links_edge_threshold",
  "defaults.index.runs_threshold",
  "defaults.index.wiki_file_threshold",
  "defaults.retry.max_attempts",
  // R-016
  "defaults.heartbeat_timeout_ms",
  // R-017
  "models.advisorRounds",
  "models.importanceGate",
  "models.thresholds.mid",
  "models.thresholds.powerful",
  // L5 (V12): knowledge-tier integer knobs — coerce so the resolver (which requires a
  // number) keeps them instead of dropping a string value.
  "models.knowledge.maxDepth",
  "models.knowledge.maxBranching",
  "models.knowledge.maxFiles",
  "models.knowledge.maxTokens",
  "models.knowledge.batchSize",
  "defaults.lean_lead.hands_on_edit_threshold",
  // rf-wi-01 (G1)
  "defaults.lifecycle_gate.adhoc_activity_threshold",
  // rf-wi-01 (G1)
  // S5: without this, `config set capability.suggestion_budget 2` persists the STRING
  // "2", which the resolver then drops as a non-number (adversarial-review finding).
  "capability.suggestion_budget"
]);
var JSON_ARRAY_PATHS = /* @__PURE__ */ new Set(["capability.starter_roles"]);
var NUMBER_PATHS = /* @__PURE__ */ new Set([
  "defaults.update.cadence_hours",
  "defaults.index.kg_size_threshold_mb",
  "defaults.capability_manifest_ttl_s",
  // R-018: positive number (seconds)
  "models.recallScoreThreshold",
  "models.ingestSimilarityGate",
  // L5 (V12): knowledge-tier [0,1] ratio knobs.
  "models.knowledge.minTopicImportance",
  "models.knowledge.relMinConf"
]);
var NUMERIC_RANGE = {
  // startup caps — resolver CLAMPS (config-cli.ts:1539-1540); reject so persisted == effective.
  "loop_cap": { min: 1, max: 256 },
  "codex_cap": { min: 1, max: 10 },
  // models scalars — resolver drops-to-default if out of range (config-cli.ts:1432,1453).
  "models.advisorRounds": { min: 1 },
  "models.importanceGate": { min: 1, max: 5 },
  "models.ingestSimilarityGate": { min: 0, max: 1 },
  // config-cli.ts:1456
  // knowledge tier (config-cli.ts:1484-1496).
  "models.knowledge.maxDepth": { min: 1 },
  "models.knowledge.maxBranching": { min: 1 },
  "models.knowledge.maxFiles": { min: 1 },
  "models.knowledge.maxTokens": { min: 1 },
  "models.knowledge.batchSize": { min: 1 },
  "models.knowledge.minTopicImportance": { min: 0, max: 1 },
  "models.knowledge.relMinConf": { min: 0, max: 1 },
  "models.recallScoreThreshold": { min: 0, max: 1 },
  // validate: float 0–1 (config-cli.ts:992)
  // "positive number" keys (fractional ok) — resolver REJECTS <= 0 (config-cli.ts:1249,1276).
  "defaults.index.kg_size_threshold_mb": { min: 0, exclusiveMin: true },
  "defaults.capability_manifest_ttl_s": { min: 0, exclusiveMin: true },
  "defaults.update.cadence_hours": { min: 0, exclusiveMin: true },
  // "positive integer" keys (smallest is 1) — validate REJECTS < 1 (config-cli.ts:1221,1243,1269).
  "defaults.retry.max_attempts": { min: 1 },
  "defaults.heartbeat_timeout_ms": { min: 1 },
  "defaults.index.kg_node_threshold": { min: 1 },
  "defaults.index.links_edge_threshold": { min: 1 },
  "defaults.index.runs_threshold": { min: 1 },
  "defaults.index.wiki_file_threshold": { min: 1 },
  // rf-wi-01 (G1): positive-integer thresholds — the guards ignore <1 (degrade to default).
  "defaults.lean_lead.hands_on_edit_threshold": { min: 1 },
  "defaults.lifecycle_gate.adhoc_activity_threshold": { min: 1 },
  // S5 (cap-loc-D04/F10): the budget is fixed at 4 and 0 is legal ("profile but never
  // propose"). Range-checked at WRITE time so persisted == effective — the resolver
  // clamps, and a `config set 9` that silently became 4 would be a lie to the operator.
  "capability.suggestion_budget": {
    min: CAPABILITY_SUGGESTION_BUDGET_MIN,
    max: CAPABILITY_SUGGESTION_BUDGET_MAX
  }
};
function rangeError(keyPath, n, raw) {
  const r = NUMERIC_RANGE[keyPath];
  if (!r) return null;
  const belowMin = r.exclusiveMin ? n <= r.min : n < r.min;
  if (belowMin || r.max !== void 0 && n > r.max) {
    const lo = r.exclusiveMin ? `> ${r.min}` : `>= ${r.min}`;
    const bound = r.max !== void 0 ? `in ${r.exclusiveMin ? "(" : "["}${r.min}, ${r.max}]` : lo;
    return `value for "${keyPath}" must be ${bound} (got "${raw}") \u2014 the resolver rejects/drops out-of-range values`;
  }
  return null;
}
var VALID_VALUES = {
  rigor: /* @__PURE__ */ new Set(["quick", "standard", "deep"]),
  review: /* @__PURE__ */ new Set(["local", "cross", "off"]),
  host: /* @__PURE__ */ new Set(["claude", "codex", "auto"]),
  agent_mode: /* @__PURE__ */ new Set(["team", "agent", "subagent", "auto"]),
  index: /* @__PURE__ */ new Set(["auto", "off"]),
  codex_skip_enforcement: /* @__PURE__ */ new Set(["warn", "block"]),
  "workspace.mode": /* @__PURE__ */ new Set(["auto", "on", "off"]),
  "defaults.adversarial": /* @__PURE__ */ new Set(["on", "off"]),
  "defaults.update.mode": /* @__PURE__ */ new Set(["auto", "notify", "off"]),
  "defaults.review_workflow": /* @__PURE__ */ new Set(["standard", "cross", "minimal"]),
  "defaults.skill_policy": /* @__PURE__ */ new Set(["standard", "conservative"]),
  "defaults.reporting": /* @__PURE__ */ new Set(["standard", "quiet", "verbose"]),
  "defaults.wiki.share_mode": /* @__PURE__ */ new Set(["team", "private"]),
  "security.bypass_permissions_policy": /* @__PURE__ */ new Set(["deny", "audit", "allow"]),
  "secrets_policy.fail_mode_durable": /* @__PURE__ */ new Set(["closed", "open"]),
  "secrets_policy.fail_mode_telemetry": /* @__PURE__ */ new Set(["open", "closed"]),
  "models.cacheTTL.coordinator": /* @__PURE__ */ new Set(["1h", "5m", "off"]),
  "models.cacheTTL.leaf": /* @__PURE__ */ new Set(["1h", "5m", "off"]),
  "defaults.retry.backoff": /* @__PURE__ */ new Set(["immediate", "linear", "exponential"]),
  // R-016
  // S5 (cap-loc-D04). Registered here, not only in the schema: without a VALID_VALUES
  // entry `config set capability.resolver_mode typo` PERSISTS the invalid enum, and
  // the write path is exactly where a typo must be refused (adversarial-review finding).
  // Sourced from the same frozen vocabularies the schema uses — no second list to drift.
  "capability.resolver_mode": new Set(CAPABILITY_RESOLVER_MODES),
  "capability.auto_create_policy": new Set(CAPABILITY_AUTO_CREATE_POLICIES)
};
function validateValue(keyPath, rawValue) {
  if (keyPath.startsWith("roles.") && ROLE_ALIASES.has(keyPath.slice("roles.".length))) {
    if (rawValue === "null" || rawValue === "none") return null;
    if (!normalizeHostId(rawValue)) {
      return `invalid value "${rawValue}" for key "${keyPath}" \u2014 valid: ${[...KNOWN_HOST_IDS4].join("|")} or null`;
    }
    return null;
  }
  if (keyPath === "roles") {
    let parsed;
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      return `value for "roles" looks like JSON but failed to parse: ${rawValue}`;
    }
    if (!isPlainObject7(parsed)) return `value for "roles" must be an object { host?, advisory?, adversarial? }`;
    const rejects = validateRoles(parsed);
    return rejects.length > 0 ? rejects[0] : null;
  }
  if (keyPath === "host_profiles" || keyPath.startsWith("host_profiles.")) {
    if (HP_ENABLED_RE.test(keyPath) && rawValue !== "true" && rawValue !== "false") {
      return `value for "${keyPath}" must be true or false (got "${rawValue}")`;
    }
    const coerced = coerceValue(keyPath, rawValue);
    let block;
    if (keyPath === "host_profiles") {
      if (!isPlainObject7(coerced)) return `value for "host_profiles" must be an object keyed by host_id`;
      block = coerced;
    } else {
      const parts = keyPath.split(".");
      const id = parts[1];
      const rest = parts.slice(2);
      const entry = rest.length === 0 ? coerced : deepSet({}, rest.join("."), coerced);
      block = { [id]: entry };
    }
    const rejects = validateHostProfiles(block);
    return rejects.length > 0 ? rejects[0] : null;
  }
  if (keyPath === "host_mode") {
    if (rawValue === "null" || rawValue === "none") return null;
    if (!HOST_MODES_SET.has(rawValue)) {
      return `invalid value "${rawValue}" for key "host_mode" \u2014 valid: ${[...HOST_MODES_SET].join("|")} or null`;
    }
    return null;
  }
  if (keyPath in VALID_VALUES) {
    const valid = VALID_VALUES[keyPath];
    if (!valid.has(rawValue)) {
      return `invalid value "${rawValue}" for key "${keyPath}" \u2014 valid: ${[...valid].join("|")}`;
    }
    return null;
  }
  if (BOOLEAN_PATHS.has(keyPath)) {
    if (rawValue !== "true" && rawValue !== "false") {
      return `value for "${keyPath}" must be true or false (got "${rawValue}") \u2014 only the exact literals "true" and "false" are accepted`;
    }
    return null;
  }
  if (INTEGER_PATHS.has(keyPath)) {
    const n = Number(rawValue);
    if (!Number.isFinite(n) || !Number.isInteger(n)) {
      return `value for "${keyPath}" must be an integer (got "${rawValue}")`;
    }
    return rangeError(keyPath, n, rawValue);
  }
  if (NUMBER_PATHS.has(keyPath)) {
    const n = Number(rawValue);
    if (!Number.isFinite(n)) {
      return `value for "${keyPath}" must be a number (got "${rawValue}")`;
    }
    return rangeError(keyPath, n, rawValue);
  }
  if (rawValue === "null" && (keyPath === "initiative_default" || keyPath === "loops")) {
    return null;
  }
  if (rawValue.startsWith("[") || rawValue.startsWith("{")) {
    try {
      const parsed = JSON.parse(rawValue);
      if (JSON_ARRAY_PATHS.has(keyPath) && !Array.isArray(parsed)) {
        return `value for "${keyPath}" must be a JSON array (got ${rawValue})`;
      }
    } catch {
      return `value for "${keyPath}" looks like JSON but failed to parse: ${rawValue}`;
    }
    return null;
  }
  if (JSON_ARRAY_PATHS.has(keyPath)) {
    return `value for "${keyPath}" must be a JSON array (got "${rawValue}") \u2014 e.g. '["backend","qa"]'`;
  }
  return null;
}
function coerceValue(keyPath, rawValue) {
  if ((rawValue === "null" || rawValue === "none") && keyPath.startsWith("roles.")) {
    return null;
  }
  if (keyPath.startsWith("roles.") && ROLE_ALIASES.has(keyPath.slice("roles.".length))) {
    return normalizeHostId(rawValue) ?? rawValue;
  }
  if (HP_ENABLED_RE.test(keyPath)) {
    return rawValue === "true";
  }
  if (rawValue === "null" && (keyPath === "initiative_default" || keyPath === "loops")) {
    return null;
  }
  if (keyPath === "host_mode" && (rawValue === "null" || rawValue === "none")) {
    return null;
  }
  if (BOOLEAN_PATHS.has(keyPath)) {
    return rawValue === "true";
  }
  if (INTEGER_PATHS.has(keyPath)) {
    return parseInt(rawValue, 10);
  }
  if (NUMBER_PATHS.has(keyPath)) {
    return Number(rawValue);
  }
  if (rawValue.startsWith("[") || rawValue.startsWith("{")) {
    try {
      return JSON.parse(rawValue);
    } catch {
      return rawValue;
    }
  }
  return rawValue;
}
function isPlainObject7(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function deepSet(obj, keyPath, value) {
  const parts = keyPath.split(".");
  for (const p of parts) {
    if (PROTO_POISON_KEYS.has(p)) throw new Error(`dangerous key "${p}" rejected`);
  }
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!isPlainObject7(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part];
  }
  cursor[parts[parts.length - 1]] = value;
  return obj;
}
function readModifyWrite(filePath, keyPath, value) {
  let existing = {};
  if (fs23.existsSync(filePath)) {
    const raw = fs23.readFileSync(filePath, "utf8");
    try {
      existing = JSON.parse(raw);
    } catch (e) {
      throw new Error(
        `cannot parse existing file ${filePath} \u2014 ${e.message}. Fix the file manually before using config set.`
      );
    }
  }
  deepSet(existing, keyPath, value);
  const dir = path30.dirname(filePath);
  fs23.mkdirSync(dir, { recursive: true });
  fs23.writeFileSync(filePath, JSON.stringify(existing, null, 2) + "\n");
}
function discoverWorkspaceRoot(startDir) {
  const absStart = path30.resolve(startDir);
  const fsRoot = path30.parse(absStart).root;
  let current = absStart;
  while (true) {
    const manifestPath = path30.join(durableGuildDir(current), "workspace.json");
    if (fs23.existsSync(manifestPath)) {
      let manifest = null;
      try {
        manifest = JSON.parse(fs23.readFileSync(manifestPath, "utf8"));
      } catch {
        const parent2 = path30.dirname(current);
        if (parent2 === current) break;
        current = parent2;
        continue;
      }
      if (manifest.is_workspace === true) return current;
      return null;
    }
    const parent = path30.dirname(current);
    if (parent === current || current === fsRoot) break;
    current = parent;
  }
  return null;
}
function validateResolved(config, selfBuild = false) {
  const violations = [];
  if (isPlainObject7(config["models"])) {
    violations.push(...validateModels(config["models"]));
  }
  if (isPlainObject7(config["security"])) {
    violations.push(...validateSecurity(config["security"]));
  }
  if (isPlainObject7(config["secrets_policy"])) {
    violations.push(...validateSecretsPolicy(config["secrets_policy"]));
  }
  if (isPlainObject7(config["mcp"])) {
    violations.push(...validateMcp(config["mcp"]));
  }
  if (isPlainObject7(config["defaults"])) {
    violations.push(...validateDefaults(config["defaults"], selfBuild));
  }
  if (isPlainObject7(config["roles"])) {
    violations.push(...validateRoles(config["roles"]));
  }
  if (isPlainObject7(config["host_profiles"])) {
    violations.push(...validateHostProfiles(config["host_profiles"]));
  }
  if (isPlainObject7(config["remote_store"])) {
    violations.push(...remoteStorePolicyProblems(remoteStorePolicyFrom(config["remote_store"])).map((p) => `remote_store: ${p}`));
  }
  return violations;
}
var CONFIG_SUBCOMMANDS = Object.freeze([
  "set",
  "role",
  "show",
  "validate",
  "providers",
  "update-mcp-hashes",
  "reconcile",
  "ui"
]);
function isConfigSubcommand(value) {
  return CONFIG_SUBCOMMANDS.includes(value);
}
function parseArgs4(argv) {
  const args = argv.slice(2);
  if (args.length === 0) {
    return {
      error: `Usage: config-cmd.ts <${CONFIG_SUBCOMMANDS.join("|")}> [options...]
  set <key> <value> --scope workspace|project|local [--cwd <p>]
  role <host|advisory|adversarial> <host_id|null> --scope workspace|project|local [--cwd <p>]
  show --sources [--render] [--cwd <p>]
  show --render [--cwd <p>]
  validate --effective [--cwd <p>]
  providers detect [--cwd <p>]
  ui <list|get|sources|set> [--host <id>] [--group <g>] [--cwd <p>]
  ui set <key> <value> --scope workspace|project|local [--confirm <strength>] [--host <id>] [--cwd <p>]
  update-mcp-hashes --tools <json-file> --scope workspace|project|local [--cwd <p>]
  reconcile <check|sync|repair> [--cwd <p>]   (config init = reconcile sync)`
    };
  }
  const sub = args[0];
  if (!isConfigSubcommand(sub)) {
    return {
      error: `unknown subcommand "${sub}" \u2014 expected: ${CONFIG_SUBCOMMANDS.join(", ")}`
    };
  }
  let reconcileMode;
  if (sub === "reconcile") {
    const m = args[1];
    if (!m || m.startsWith("--") || !RECONCILE_MODES.includes(m)) {
      return { error: `reconcile requires a mode \u2014 expected: ${RECONCILE_MODES.join("|")} (e.g. reconcile sync [--cwd <p>])` };
    }
    reconcileMode = m;
  }
  let key;
  let rawValue;
  let scope;
  let cwd = process.cwd();
  let showSources = false;
  let showRender = false;
  let validateEffective = false;
  let selfBuild = false;
  let providersVerb;
  let uiVerb;
  let uiHost;
  let uiGroup;
  let uiConfirm;
  if (sub === "providers") {
    if (args[1] && !args[1].startsWith("--")) {
      providersVerb = args[1];
      if (providersVerb !== "detect") {
        return { error: `unknown providers sub-verb "${providersVerb}" \u2014 expected: detect` };
      }
    } else {
      return { error: "providers requires a sub-verb \u2014 expected: providers detect [--cwd <p>]" };
    }
  }
  if (sub === "ui") {
    if (args[1] && !args[1].startsWith("--")) {
      uiVerb = args[1];
      if (uiVerb !== "list" && uiVerb !== "get" && uiVerb !== "sources" && uiVerb !== "set") {
        return { error: `unknown ui sub-verb "${uiVerb}" \u2014 expected: list, get, sources, set` };
      }
    } else {
      return { error: "ui requires a sub-verb \u2014 expected: ui <list|get|sources|set> [options...]" };
    }
  }
  const flagStart = sub === "providers" || sub === "reconcile" || sub === "ui" ? 2 : 1;
  const positionals = [];
  let toolsFile;
  for (let i = flagStart; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--sources") {
      showSources = true;
    } else if (arg === "--render") {
      showRender = true;
    } else if (arg === "--effective") {
      validateEffective = true;
    } else if (arg === "--self-build") {
      selfBuild = true;
    } else if (arg === "--cwd" && args[i + 1]) {
      cwd = args[++i];
    } else if (arg.startsWith("--cwd=")) {
      cwd = arg.slice("--cwd=".length);
    } else if (arg === "--scope" && args[i + 1]) {
      const s = args[++i];
      if (s !== "workspace" && s !== "project" && s !== "local") {
        return { error: `invalid --scope "${s}" \u2014 valid: workspace|project|local` };
      }
      scope = s;
    } else if (arg.startsWith("--scope=")) {
      const s = arg.slice("--scope=".length);
      if (s !== "workspace" && s !== "project" && s !== "local") {
        return { error: `invalid --scope "${s}" \u2014 valid: workspace|project|local` };
      }
      scope = s;
    } else if (arg === "--tools" && args[i + 1]) {
      toolsFile = args[++i];
    } else if (arg.startsWith("--tools=")) {
      toolsFile = arg.slice("--tools=".length);
    } else if (arg === "--host" && args[i + 1]) {
      uiHost = args[++i];
    } else if (arg.startsWith("--host=")) {
      uiHost = arg.slice("--host=".length);
    } else if (arg === "--group" && args[i + 1]) {
      uiGroup = args[++i];
    } else if (arg.startsWith("--group=")) {
      uiGroup = arg.slice("--group=".length);
    } else if (arg === "--confirm" && args[i + 1]) {
      uiConfirm = args[++i];
    } else if (arg.startsWith("--confirm=")) {
      uiConfirm = arg.slice("--confirm=".length);
    } else if (!arg.startsWith("--")) {
      positionals.push(arg);
    }
  }
  if (sub === "set") {
    [key, rawValue] = positionals;
    if (!key || rawValue === void 0) {
      return { error: "set requires: <key> <value>" };
    }
    if (!scope) {
      return { error: "set requires --scope workspace|project|local" };
    }
  }
  let roleAlias;
  if (sub === "role") {
    [roleAlias, rawValue] = positionals;
    if (!roleAlias || rawValue === void 0) {
      return { error: "role requires: <host|advisory|adversarial> <host_id|null>" };
    }
    if (!scope) {
      return { error: "role requires --scope workspace|project|local" };
    }
  }
  if (sub === "update-mcp-hashes" && !scope) {
    return { error: "update-mcp-hashes requires --scope workspace|project|local" };
  }
  if (sub === "ui") {
    if (uiVerb === "get") {
      [key] = positionals;
      if (!key) return { error: "ui get requires: <key> [--host <id>] [--cwd <p>]" };
    } else if (uiVerb === "set") {
      [key, rawValue] = positionals;
      if (!key || rawValue === void 0) {
        return { error: "ui set requires: <key> <value> [--scope workspace|project|local] [--confirm <strength>]" };
      }
      if (!scope) scope = "project";
    }
  }
  return {
    subcommand: sub,
    providersVerb,
    uiVerb,
    reconcileMode,
    toolsFile,
    key,
    rawValue,
    roleAlias,
    scope,
    cwd,
    showSources,
    showRender,
    validateEffective,
    selfBuild,
    uiHost,
    uiGroup,
    uiConfirm
  };
}
function cmdSetPolicy(keyPath, rawValue, scope, cwd) {
  if (!isPolicyKey(keyPath)) {
    const inventory = /^(models|hosts|host_profiles|host)(\.|$)/.test(keyPath) || /^roles\.[^.]+\.(model|host)(\.|$)/.test(keyPath);
    process.stdout.write(
      `[config-cmd] ERROR: '${keyPath}' is not a policy key, so \`config set\` refuses it.` + (inventory ? ` It names host or model inventory, which is SESSION state on the run record (guild.session_binding.v1), never a durable file (KTD22).` : ``) + `
  Durable config holds exactly these ${POLICY_KEYS.length} keys:
` + POLICY_KEYS.map((k) => `    ${k.key}`).join("\n") + `
  Inspect this session's host and models with \`guild config models\`.
`
    );
    return 1;
  }
  let coerced;
  try {
    coerced = JSON.parse(rawValue);
  } catch {
    coerced = rawValue;
  }
  let canonical;
  try {
    canonical = assertPolicyWrite(keyPath, coerced, { knownHostIds: HOST_IDS });
  } catch (e) {
    if (e instanceof PolicyRejectedError) {
      process.stdout.write(`[config-cmd] ERROR: ${e.message}
`);
      return 1;
    }
    throw e;
  }
  let targetFile;
  if (scope === "workspace") {
    const wsRoot = discoverWorkspaceRoot(cwd);
    if (!wsRoot) {
      process.stdout.write(
        `[config-cmd] ERROR: --scope workspace requires a workspace root (found by checking ${cwd} and walking up for .guild/workspace.json with is_workspace:true)
`
      );
      return 1;
    }
    const ws = policyFilesFor(wsRoot, "workspace");
    if (!ws) {
      process.stdout.write(`[config-cmd] ERROR: ${wsRoot} does not own workspace scope
`);
      return 1;
    }
    targetFile = ws.config;
  } else {
    const project = policyFilesFor(cwd, "project");
    if (!project) {
      process.stdout.write(`[config-cmd] ERROR: ${cwd} does not own project scope
`);
      return 1;
    }
    targetFile = scope === "project" ? project.config : project.local;
  }
  try {
    fs23.mkdirSync(path30.dirname(targetFile), { recursive: true });
    readModifyWrite(targetFile, canonical, coerced);
  } catch (e) {
    process.stdout.write(`[config-cmd] ERROR: ${e.message}
`);
    return 1;
  }
  process.stdout.write(
    `[config-cmd] SET ${canonical} = ${JSON.stringify(coerced)}
  scope: ${scope}
  file:  ${targetFile}
  written: ${path30.basename(targetFile)}
`
  );
  return 0;
}
function cmdSet(keyPath, rawValue, scope, cwd) {
  return cmdSetPolicy(keyPath, rawValue, scope, cwd);
}
function cmdRole(alias, rawValue, scope, cwd) {
  if (!ROLE_ALIASES.has(alias)) {
    process.stdout.write(
      `[config-cmd] ERROR: unknown role "${alias}" \u2014 valid: ${[...ROLE_ALIASES].join("|")}
`
    );
    return 1;
  }
  void rawValue;
  void scope;
  void cwd;
  process.stdout.write(
    `[config-cmd] ERROR: \`config role ${alias}\` writes 'roles.${alias}', which names a host \u2014 durable config is policy only (KTD22). Host and model are bound per session on the run record (guild.session_binding.v1), never pinned in a file.
  Inspect this session's binding:  guild config models
  Durable config holds exactly these ${POLICY_KEYS.length} keys:
` + POLICY_KEYS.map((k) => `    ${k.key}`).join("\n") + `
  A lane's tier is pinned in the plan (\`tier:\`), not in config.
`
  );
  return 1;
}
function appendPolicySourceLines(lines, cwd) {
  lines.push("POLICY  (.guild/config/*.json \u2014 the closed key set, KTD22)");
  let resolved;
  try {
    resolved = resolvePolicy({ cwd, workspaceRoot: discoverWorkspaceRoot(cwd), knownHostIds: HOST_IDS });
  } catch (e) {
    lines.push(`  REFUSED: ${e.message}`);
    lines.push("");
    return;
  }
  const byLayer = new Map(resolved.files.map((f) => [f.layer, f.file]));
  for (const spec of POLICY_KEYS) {
    const value = policyValue(resolved, spec.key);
    const layer = resolved.sources[spec.key] ?? "builtin";
    const file = byLayer.get(layer);
    lines.push(
      `  ${spec.key} = ${JSON.stringify(value ?? null)}  [${layer}]` + (file ? `  ${file}` : "")
    );
  }
  if (resolved.files.length === 0) {
    lines.push("  (no policy file on disk \u2014 every key is at its builtin default)");
  }
  const overlay = policyOverlayFile(cwd);
  const overlayRead = resolved.files.find((f) => f.layer === "overlay");
  lines.push(
    overlayRead ? `  overlay: ${overlayRead.file}  (read)` : `  overlay: ${overlay ?? "(unresolvable root)"}  (absent)`
  );
  for (const a of resolved.legacyAliases) {
    lines.push(
      `  ${a.legacy} \u2192 ${a.key}  [legacy-alias${a.shadowed ? " (shadowed)" : ""}]  ${a.file}`
    );
  }
  lines.push("");
  lines.push("LEGACY SETTINGS  (.guild/settings.json \u2014 inventory, retired by T07)");
}
function cmdShowSources(cwd) {
  const policyLines = [];
  appendPolicySourceLines(policyLines, cwd);
  let result;
  try {
    result = resolveSettings2({ cwd });
  } catch (e) {
    process.stdout.write(policyLines.join("\n") + "\n");
    process.stdout.write(
      `[config-cmd] ERROR: could not resolve settings \u2014 ${e.message}
`
    );
    return 1;
  }
  const { config, sources } = result;
  const configObj = config;
  const allKeys = new Set(Object.keys(configObj));
  for (const key of Object.keys(sources)) {
    if (key.startsWith("workspace.")) continue;
    if (!key.includes(".")) {
      allKeys.add(key);
      continue;
    }
    const v = getByPathLocal(configObj, key);
    if (v !== void 0 && !(isPlainObject7(v) && Object.keys(v).length > 0)) allKeys.add(key);
  }
  allKeys.delete("_rigorExpanded");
  const sorted = [...allKeys].sort();
  const lines = [];
  for (const key of sorted) {
    if (key.startsWith("_")) continue;
    const source = sources[key] ?? "builtin";
    const rawVal = key.includes(".") ? getByPathLocal(configObj, key) : configObj[key];
    let valDisplay;
    if (rawVal === null) {
      valDisplay = "null";
    } else if (typeof rawVal === "object") {
      valDisplay = JSON.stringify(rawVal);
    } else {
      valDisplay = String(rawVal);
    }
    lines.push(`${key} = ${valDisplay}  [${source}]`);
  }
  const wsModeSource = sources["workspace.mode"] ?? sources["workspace"] ?? "builtin";
  const wsMode = config.workspace?.mode ?? "auto";
  lines.push(`workspace.mode = ${wsMode}  [${wsModeSource}]`);
  appendPermissionSourceLines(lines, config, sources);
  process.stdout.write([...policyLines, ...lines].join("\n") + "\n");
  return 0;
}
function permissionInputs(config) {
  const auto_approve = Array.isArray(config.auto_approve) ? config.auto_approve : [];
  const bp = config.security?.bypass_permissions_policy;
  const bypass_permissions_policy = bp === "deny" || bp === "allow" || bp === "audit" ? bp : "audit";
  const hm = config.host_mode;
  const host_mode = typeof hm === "string" && ["read_only", "ask", "accept_edits", "auto", "bypass_all"].includes(hm) ? hm : void 0;
  return { auto_approve, bypass_permissions_policy, ...host_mode !== void 0 ? { host_mode } : {} };
}
function appendPermissionSourceLines(lines, config, sources) {
  const { auto_approve, bypass_permissions_policy, host_mode } = permissionInputs(config);
  const table = resolvePermissionPolicy({ auto_approve, bypass_permissions_policy, host_mode });
  const gatesSrc = sources["auto_approve"] ?? "builtin";
  const bypassSrc = nearestSource("security.bypass_permissions_policy", sources);
  const hostModeSrc = sources["host_mode"] ?? "builtin";
  lines.push("");
  lines.push("\u2500\u2500 phase-permission decisions (host_mode \xD7 guild_gates \xD7 bypass) \u2500\u2500");
  lines.push(
    `inputs: auto_approve=${JSON.stringify(auto_approve)} [${gatesSrc}]  \xB7  security.bypass_permissions_policy=${bypass_permissions_policy} [${bypassSrc}]  \xB7  host_mode=${host_mode ?? "unset (host default: ask)"} [${hostModeSrc}]`
  );
  for (const phase of PHASES) {
    for (const gate of GATE_TYPES) {
      const key = cellKey(phase, gate);
      const d = table[key];
      lines.push(
        `${key.padEnd(18)} host_mode=${d.host_mode} [${hostModeSrc}]  guild_gates=${d.guild_gates} [${gatesSrc}]  bypass=${d.bypass} [${bypassSrc}]`
      );
    }
  }
}
function cmdShowRender(cwd) {
  let result;
  try {
    result = resolveSettings2({ cwd });
  } catch (e) {
    process.stdout.write(
      `[config-cmd] ERROR: could not resolve settings \u2014 ${e.message}
`
    );
    return 1;
  }
  const { config, sources } = result;
  const { auto_approve, bypass_permissions_policy, host_mode } = permissionInputs(config);
  const permissions = resolvePermissionPolicy({ auto_approve, bypass_permissions_policy, host_mode });
  const renderedAt = (/* @__PURE__ */ new Date()).toISOString();
  const renders = renderAllHostConfigs({
    config,
    permissions,
    sources,
    options: { renderedAt }
  });
  const lines = [];
  lines.push(`[config-cmd] show --render \u2014 per-host config (5 hosts)`);
  lines.push(`  rendered_at : ${renderedAt}`);
  lines.push("");
  let anyBlocked = false;
  for (const hostId of Object.keys(renders)) {
    const r = renders[hostId];
    if (r.blocked) anyBlocked = true;
    const modelStr = r.models ? `cheap=${r.models.cheap ?? "\u2014"} mid=${r.models.mid ?? "\u2014"} powerful=${r.models.powerful ?? "\u2014"}` : "(none)";
    const permCount = r.permissions ? Object.keys(r.permissions).length : 0;
    lines.push(
      `\u25B8 ${String(hostId).padEnd(11)} family=${r.family} surface=${r.surface_kind} provenance=${r.provenance}  ok=${r.ok}${r.blocked ? " BLOCKED" : ""}`
    );
    lines.push(`    models      : ${modelStr}`);
    lines.push(`    permissions : ${permCount} cell(s)${r.roles ? `  \xB7 roles=${JSON.stringify(r.roles)}` : ""}`);
    if (r._unsupported && r._unsupported.length > 0) {
      lines.push(`    _unsupported: ${r._unsupported.map((u) => u.field).join(", ")}`);
    }
    if (r._redactions && r._redactions.length > 0) {
      lines.push(
        `    _redactions : ${r._redactions.map((x) => `${x.field}(${x.reason})`).join(", ")}`
      );
    }
  }
  if (anyBlocked) {
    lines.push("");
    lines.push(
      `  \u26A0 one or more host renders are BLOCKED (fail-closed): a local-scope or secret value was detected \u2014 a real shared write of that host config would be refused.`
    );
  }
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}
var DEFAULT_UI_HOST = "claude-code-cli";
function defaultUiHostFromEnv(env = process.env) {
  const raw = (env["GUILD_HOST_ID"] ?? env["GUILD_HOST"] ?? "").trim();
  if (!raw || raw === "auto") return DEFAULT_UI_HOST;
  return normalizeHostId(raw) ?? raw;
}
function resolveUiHost(uiHost) {
  const host = uiHost ?? defaultUiHostFromEnv();
  if (!HOST_IDS.includes(host)) {
    return {
      error: `unknown --host "${host}" \u2014 valid registry host ids: ${HOST_IDS.join(", ")}`
    };
  }
  return { host };
}
function buildUiSurfaceFor(cwd, host, group) {
  let result;
  try {
    result = resolveSettings2({ cwd });
  } catch (e) {
    return { error: `could not resolve settings \u2014 ${e.message}` };
  }
  const { config, sources } = result;
  const { auto_approve, bypass_permissions_policy, host_mode } = permissionInputs(config);
  const permissions = resolvePermissionPolicy({ auto_approve, bypass_permissions_policy, host_mode });
  const surface = buildHostConfigUiSurface({
    host,
    config,
    sources,
    permissions,
    renderedAt: (/* @__PURE__ */ new Date()).toISOString(),
    groupFilter: group
  });
  return { surface };
}
function formatKeyRow(v) {
  const lines = [];
  const dep = v.deprecated ? " (deprecated)" : "";
  lines.push(`  \u2022 ${v.key}${dep}`);
  lines.push(`      ${v.label}  \xB7  ${v.control}  \xB7  value=${v.value}  [${v.source}]${v.unset ? " (default)" : ""}`);
  lines.push(
    `      safety=${v.safety_class}  confirm=${v.confirmation_strength}  scopes=${v.scope_support.join("/")}  edit=${v.editability}  component=${v.native_component}`
  );
  return lines;
}
function printBlockedSurface(s, lines) {
  lines.push(`[config-cmd] ui \u2014 host "${s.host_id}" (family=${s.family} surface=${s.surface_kind})`);
  lines.push(`  \u26A0 BLOCKED \u2014 no native config surface for this host in this build.`);
  lines.push(
    `  App/connector hosts are an OPEN blocker (L0): only CLI/agents-file hosts (${[...CLI_NATIVE_HOSTS].join(", ")}) have a native render/edit surface.`
  );
}
function cmdUiList(cwd, uiHost, group) {
  const hostRes = resolveUiHost(uiHost);
  if ("error" in hostRes) {
    process.stdout.write(`[config-cmd] ERROR: ${hostRes.error}
`);
    return 1;
  }
  const built = buildUiSurfaceFor(cwd, hostRes.host, group);
  if ("error" in built) {
    process.stdout.write(`[config-cmd] ERROR: ${built.error}
`);
    return 1;
  }
  const s = built.surface;
  const lines = [];
  if (s.blocked) {
    printBlockedSurface(s, lines);
    process.stdout.write(lines.join("\n") + "\n");
    return 0;
  }
  lines.push(
    `[config-cmd] ui list \u2014 host "${s.host_id}" (family=${s.family} surface=${s.surface_kind} provenance=${s.provenance})`
  );
  lines.push(`  ${s.key_count} key(s) across ${s.groups.length} group(s)${group ? ` (group=${group})` : ""}`);
  if (group && s.groups.length === 0) {
    lines.push(`  (no keys for group "${group}")`);
  }
  for (const g of s.groups) {
    lines.push("");
    lines.push(`\u25B8 ${g.group}  (${g.keys.length})`);
    for (const v of g.keys) lines.push(...formatKeyRow(v));
  }
  const r = s.native_render;
  if (r) {
    lines.push("");
    const modelStr = r.models ? `cheap=${r.models.cheap ?? "\u2014"} mid=${r.models.mid ?? "\u2014"} powerful=${r.models.powerful ?? "\u2014"}` : "(none)";
    lines.push(`  native projection: models[${modelStr}]  permissions=${r.permissions ? Object.keys(r.permissions).length : 0} cell(s)`);
  }
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}
function cmdUiGet(cwd, key, uiHost) {
  const hostRes = resolveUiHost(uiHost);
  if ("error" in hostRes) {
    process.stdout.write(`[config-cmd] ERROR: ${hostRes.error}
`);
    return 1;
  }
  const built = buildUiSurfaceFor(cwd, hostRes.host, void 0);
  if ("error" in built) {
    process.stdout.write(`[config-cmd] ERROR: ${built.error}
`);
    return 1;
  }
  const s = built.surface;
  const lines = [];
  if (s.blocked) {
    printBlockedSurface(s, lines);
    process.stdout.write(lines.join("\n") + "\n");
    return 0;
  }
  let found;
  for (const g of s.groups) {
    found = g.keys.find((k) => k.key === key);
    if (found) break;
  }
  if (!found) {
    process.stdout.write(
      `[config-cmd] ERROR: unknown config key "${key}" \u2014 not in the CONFIG_UI_METADATA table (or not visible to host "${s.host_id}")
`
    );
    return 1;
  }
  lines.push(`[config-cmd] ui get \u2014 host "${s.host_id}"`);
  lines.push(...formatKeyRow(found));
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}
function cmdUiSources(cwd, uiHost, group) {
  const hostRes = resolveUiHost(uiHost);
  if ("error" in hostRes) {
    process.stdout.write(`[config-cmd] ERROR: ${hostRes.error}
`);
    return 1;
  }
  const built = buildUiSurfaceFor(cwd, hostRes.host, group);
  if ("error" in built) {
    process.stdout.write(`[config-cmd] ERROR: ${built.error}
`);
    return 1;
  }
  const s = built.surface;
  const lines = [];
  if (s.blocked) {
    printBlockedSurface(s, lines);
    process.stdout.write(lines.join("\n") + "\n");
    return 0;
  }
  lines.push(`[config-cmd] ui sources \u2014 host "${s.host_id}" (${s.key_count} key(s))`);
  for (const g of s.groups) {
    lines.push("");
    lines.push(`\u25B8 ${g.group}`);
    for (const v of g.keys) {
      lines.push(`    ${v.key} = ${v.value}  [${v.source}]`);
    }
  }
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}
var DEFAULT_UI_SET_DEPS = {
  persist: (key, rawValue, scope, cwd) => cmdSet(key, rawValue, scope, cwd),
  // Reload through the POLICY resolver, because that is where the write landed.
  // Reading only `resolveSettings` here made the UI print `agent_mode = auto
  // [builtin]` immediately after persisting `team` to the policy file — a reload
  // that reads a different file than the write is not a reload (r2 P2).
  //
  // The legacy resolution stays UNDER it so the print still works for any key the
  // policy set does not own; a policy key wins the collision, matching the two
  // surfaces' precedence on disk.
  reload: (cwd) => {
    const legacy = resolveSettings2({ cwd });
    const config = { ...legacy.config };
    const sources = { ...legacy.sources };
    try {
      const policy = resolvePolicy({
        cwd,
        workspaceRoot: discoverWorkspaceRoot(cwd),
        knownHostIds: HOST_IDS
      });
      for (const spec of POLICY_KEYS) {
        const value = policyValue(policy, spec.key);
        const layer = policy.sources[spec.key] ?? "builtin";
        setByPathLocal(config, spec.key, value);
        sources[spec.key] = layer;
        for (const legacyKey of legacyAliasesOf(spec.key)) {
          setByPathLocal(config, legacyKey, value);
          sources[legacyKey] = layer;
        }
      }
    } catch (e) {
      throw new Error(`policy reload refused: ${e.message}`);
    }
    return { config, sources };
  }
};
function setByPathLocal(obj, dotted, value) {
  const parts = dotted.split(".");
  let cur = obj;
  for (const part of parts.slice(0, -1)) {
    const next = cur[part];
    cur[part] = next !== null && typeof next === "object" && !Array.isArray(next) ? { ...next } : {};
    cur = cur[part];
  }
  cur[parts[parts.length - 1]] = value;
}
function legacyAliasesOf(canonical) {
  return Object.entries(POLICY_KEY_ALIASES).filter(([, target]) => target === canonical).map(([legacy]) => legacy);
}
function cmdUiSet(cwd, key, rawValue, scope, uiHost, uiConfirm, deps = DEFAULT_UI_SET_DEPS) {
  const hostRes = resolveUiHost(uiHost);
  if ("error" in hostRes) {
    process.stdout.write(`[config-cmd] ERROR: ${hostRes.error}
`);
    return 1;
  }
  if (!CLI_NATIVE_HOSTS.has(hostRes.host)) {
    process.stdout.write(
      `[config-cmd] ERROR: host "${hostRes.host}" has no native config-edit surface in this build (app/connector hosts are blocked; only ${[...CLI_NATIVE_HOSTS].join(", ")} can edit natively)
`
    );
    return 1;
  }
  const plan = planConfigUiEdit({
    key,
    scope,
    providedConfirmation: parseConfirmation(uiConfirm)
  });
  if (!plan.ok) {
    process.stdout.write(`[config-cmd] ERROR: ${plan.reason}
`);
    if ((plan.reason ?? "").includes("confirmation")) {
      process.stdout.write(
        `  This is a ${plan.safety_class} key; re-run with --confirm ${plan.required_confirmation}
`
      );
    }
    return 1;
  }
  const keyErr = validateKeyPath(key);
  if (keyErr) {
    process.stdout.write(`[config-cmd] ERROR: ${keyErr}
`);
    return 1;
  }
  const valErr = validateValue(key, rawValue);
  if (valErr) {
    process.stdout.write(`[config-cmd] ERROR: ${valErr}
`);
    return 1;
  }
  const setRc = deps.persist(key, rawValue, scope, cwd);
  if (setRc !== 0) return setRc;
  let reloaded;
  try {
    reloaded = deps.reload(cwd);
  } catch (e) {
    process.stdout.write(
      `[config-cmd] ERROR: write succeeded but the post-write reload failed \u2014 ${e.message}
  the on-disk write landed but the config could not be re-resolved; run \`config show\` to inspect
`
    );
    return 1;
  }
  const newVal = getByPathLocal(reloaded.config, key);
  const layer = nearestSource(key, reloaded.sources);
  process.stdout.write(
    `[config-cmd] ui set \u2014 reloaded: ${key} = ${JSON.stringify(newVal)}  [${layer}]
  confirmation: ${plan.required_confirmation}${plan.confirmation_required ? " (satisfied)" : " (implicit \u2014 standard settings-write ask)"}
`
  );
  return 0;
}
function getByPathLocal(obj, dottedKey) {
  let cursor = obj;
  for (const part of dottedKey.split(".")) {
    if (cursor === null || typeof cursor !== "object" || Array.isArray(cursor)) return void 0;
    cursor = cursor[part];
  }
  return cursor;
}
function nearestSource(dottedKey, sources) {
  const parts = dottedKey.split(".");
  for (let i = parts.length; i >= 1; i--) {
    const src = sources[parts.slice(0, i).join(".")];
    if (src) return src;
  }
  return "builtin";
}
function contributingSettingsFiles(cwd) {
  const candidates = [
    { label: "project settings.json", file: path30.join(durableGuildDir(cwd), "settings.json") },
    { label: "project settings.local.json", file: path30.join(durableGuildDir(cwd), "settings.local.json") }
  ];
  const wsRoot = discoverWorkspaceRoot(cwd);
  if (wsRoot && path30.resolve(wsRoot) !== path30.resolve(cwd)) {
    candidates.push(
      { label: "workspace settings.json", file: path30.join(durableGuildDir(wsRoot), "settings.json") },
      { label: "workspace settings.local.json", file: path30.join(durableGuildDir(wsRoot), "settings.local.json") }
    );
  }
  return candidates;
}
function collectRawRolesHostProfilesViolations(cwd) {
  const violations = [];
  for (const { label, file } of contributingSettingsFiles(cwd)) {
    if (!fs23.existsSync(file)) continue;
    let parsed;
    try {
      parsed = JSON.parse(fs23.readFileSync(file, "utf8"));
    } catch {
      continue;
    }
    if (!isPlainObject7(parsed)) continue;
    if (isPlainObject7(parsed["roles"])) {
      for (const r of validateRoles(parsed["roles"])) {
        violations.push(`${r} \u2014 raw ${label} (${file})`);
      }
    }
    if (isPlainObject7(parsed["host_profiles"])) {
      for (const r of validateHostProfiles(parsed["host_profiles"])) {
        violations.push(`${r} \u2014 raw ${label} (${file})`);
      }
    }
    if (isPlainObject7(parsed["capability"])) {
      for (const r of validateCapability(parsed["capability"])) {
        violations.push(`${r} \u2014 raw ${label} (${file})`);
      }
    }
  }
  return violations;
}
function collectUnknownTopLevelKeyViolations(cwd) {
  const violations = [];
  const candidates = contributingSettingsFiles(cwd);
  for (const { label, file } of candidates) {
    if (!fs23.existsSync(file)) continue;
    let parsed;
    try {
      parsed = JSON.parse(fs23.readFileSync(file, "utf8"));
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) continue;
    for (const k of Object.keys(parsed)) {
      if (k.startsWith("_")) continue;
      if (!TIER1_KEYS.has(k)) {
        violations.push(
          `unknown top-level key "${k}" in ${label} (${file}) \u2014 closed key set; check spelling (known: ${[...TIER1_KEYS].join(", ")})`
        );
      }
    }
  }
  return violations;
}
function cmdValidateEffective(cwd, selfBuild) {
  let result;
  try {
    result = resolveSettings2({ cwd });
  } catch (e) {
    process.stdout.write(
      `[config-cmd] ERROR: could not resolve settings \u2014 ${e.message}
`
    );
    return 1;
  }
  const { config } = result;
  const configObj = config;
  const violations = validateResolved(configObj, selfBuild);
  violations.push(...collectUnknownTopLevelKeyViolations(cwd));
  violations.push(...collectRawRolesHostProfilesViolations(cwd));
  if (violations.length === 0) {
    process.stdout.write(
      `[config-cmd] VALID \u2014 resolved config passes all closed-key checks
`
    );
    return 0;
  }
  process.stdout.write(`[config-cmd] VIOLATIONS (${violations.length}):
`);
  for (const v of violations) {
    process.stdout.write(`  - ${v}
`);
  }
  return 1;
}
function cmdProvidersDetect(cwd, probe) {
  try {
    const stat = fs23.statSync(cwd);
    if (!stat.isDirectory()) {
      process.stdout.write(
        `[config-cmd] ERROR: --cwd "${cwd}" is not a directory
`
      );
      return 2;
    }
  } catch {
    process.stdout.write(
      `[config-cmd] ERROR: --cwd "${cwd}" does not exist or is not readable
`
    );
    return 2;
  }
  let resolvedHost = "auto";
  let resolvedReview = { mode: "local", provider: "auto" };
  try {
    const { config } = resolveSettings2({ cwd });
    resolvedHost = config.host ?? "auto";
    resolvedReview = {
      mode: config.review,
      provider: "auto"
    };
  } catch {
  }
  const resolvedProbe = probe ?? defaultProbeEnv(cwd);
  const detection = detectProviders({
    cwd,
    host: resolvedHost,
    trust: "asserted",
    probe: resolvedProbe
  });
  const rec = recommendProvider(detection, resolvedReview);
  const lines = [];
  lines.push(`[config-cmd] providers detect`);
  lines.push(`  author host family : ${detection.authorHost}`);
  lines.push(`  author trust       : ${detection.authorTrust} (settings host is a caller claim; only the run-start preflight can verify)`);
  lines.push(`  review.mode        : ${resolvedReview.mode}`);
  lines.push("");
  lines.push(
    `  ${"PROVIDER".padEnd(18)} ${"KIND".padEnd(16)} ${"FAMILY".padEnd(12)} ${"DETECTED".padEnd(9)} ${"AUTHED".padEnd(7)} ${"SELECTABLE".padEnd(11)} DETAIL`
  );
  lines.push(
    `  ${"\u2500".repeat(18)} ${"\u2500".repeat(16)} ${"\u2500".repeat(12)} ${"\u2500".repeat(9)} ${"\u2500".repeat(7)} ${"\u2500".repeat(11)} ${"\u2500".repeat(40)}`
  );
  for (const p of detection.providers) {
    const detected = p.detected ? "yes" : "no";
    const authed = p.authed ? "yes" : "no";
    const selectable = p.selectable ? "yes" : "no";
    lines.push(
      `  ${p.id.padEnd(18)} ${p.kind.padEnd(16)} ${p.family.padEnd(12)} ${detected.padEnd(9)} ${authed.padEnd(7)} ${selectable.padEnd(11)} ${p.detail}`
    );
  }
  lines.push("");
  if (rec.recommended) {
    lines.push(`  recommended cross-review : ${rec.recommended}`);
  } else {
    lines.push(`  recommended cross-review : (none)`);
  }
  lines.push(`  reason : ${rec.reason}`);
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}
function sha256Hex2(text) {
  return crypto5.createHash("sha256").update(text, "utf8").digest("hex");
}
function cmdUpdateMcpHashes(cwd, scope, toolsFile, replaceAll = false) {
  let rawTools;
  if (!toolsFile || toolsFile === "-") {
    try {
      rawTools = fs23.readFileSync("/dev/stdin", "utf8");
    } catch (e) {
      process.stdout.write(
        `[config-cmd] ERROR: could not read stdin \u2014 ${e.message}
  Pass --tools <json-file> or pipe tool descriptions to stdin.
`
      );
      return 1;
    }
  } else {
    const resolvedPath = path30.resolve(toolsFile);
    if (!fs23.existsSync(resolvedPath)) {
      process.stdout.write(`[config-cmd] ERROR: --tools file not found: ${resolvedPath}
`);
      return 1;
    }
    try {
      rawTools = fs23.readFileSync(resolvedPath, "utf8");
    } catch (e) {
      process.stdout.write(`[config-cmd] ERROR: could not read --tools file: ${e.message}
`);
      return 1;
    }
  }
  let toolDescriptions;
  try {
    toolDescriptions = JSON.parse(rawTools);
    if (typeof toolDescriptions !== "object" || toolDescriptions === null || Array.isArray(toolDescriptions)) {
      throw new Error('expected a JSON object { "tool-name": "description", ... }');
    }
  } catch (e) {
    process.stdout.write(`[config-cmd] ERROR: invalid JSON in tools input \u2014 ${e.message}
`);
    return 1;
  }
  const newHashes = {};
  for (const [name, desc] of Object.entries(toolDescriptions)) {
    if (typeof desc !== "string") {
      process.stdout.write(`[config-cmd] WARN: skipping "${name}" \u2014 description is not a string
`);
      continue;
    }
    newHashes[name] = sha256Hex2(desc);
  }
  const toolCount = Object.keys(newHashes).length;
  if (toolCount === 0) {
    process.stdout.write(`[config-cmd] WARN: no tool descriptions to hash \u2014 settings file unchanged
`);
    return 0;
  }
  let targetFile;
  if (scope === "workspace") {
    const wsRoot = discoverWorkspaceRoot(cwd);
    if (!wsRoot) {
      process.stdout.write(
        `[config-cmd] ERROR: --scope workspace requires a workspace root (found by checking ${cwd} and walking up for .guild/workspace.json with is_workspace:true)
`
      );
      return 1;
    }
    targetFile = path30.join(durableGuildDir(wsRoot), "settings.json");
  } else if (scope === "project") {
    targetFile = path30.join(durableGuildDir(cwd), "settings.json");
  } else {
    targetFile = path30.join(durableGuildDir(cwd), "settings.local.json");
  }
  let existing = {};
  if (fs23.existsSync(targetFile)) {
    const raw = fs23.readFileSync(targetFile, "utf8");
    try {
      existing = JSON.parse(raw);
    } catch (e) {
      process.stdout.write(
        `[config-cmd] ERROR: cannot parse existing file ${targetFile} \u2014 ${e.message}. Fix the file manually before using update-mcp-hashes.
`
      );
      return 1;
    }
  }
  const existingMcp = isPlainObject7(existing["mcp"]) ? existing["mcp"] : {};
  const existingHashes = isPlainObject7(existingMcp["tool_description_hashes"]) ? existingMcp["tool_description_hashes"] : {};
  const mergedHashes = replaceAll ? newHashes : { ...existingHashes, ...newHashes };
  existing["mcp"] = { ...existingMcp, tool_description_hashes: mergedHashes };
  const identity = scanHostIdentity({ mcp: existing["mcp"] }, HOST_IDS);
  if (identity.length > 0) {
    const hit = identity[0];
    process.stdout.write(
      `[config-cmd] ERROR: refusing to write '${hit.key}' \u2014 it carries '${hit.token}'. Durable config never holds host or model identity (KTD22); MCP hashes are pinned per tool, not per host.
`
    );
    return 1;
  }
  const dir = path30.dirname(targetFile);
  fs23.mkdirSync(dir, { recursive: true });
  fs23.writeFileSync(targetFile, JSON.stringify(existing, null, 2) + "\n", "utf8");
  const totalHashes = Object.keys(mergedHashes).length;
  process.stdout.write(
    `[config-cmd] update-mcp-hashes: ${toolCount} tool(s) hashed + written
  scope:  ${scope}
  file:   ${targetFile}
  total pinned hashes after update: ${totalHashes}
`
  );
  if (toolCount > 0) {
    process.stdout.write(`  tools:
`);
    for (const [name, hash] of Object.entries(newHashes)) {
      process.stdout.write(`    ${name}: ${hash.slice(0, 12)}\u2026
`);
    }
  }
  return 0;
}
function cmdReconcile(mode, cwd) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const result = reconcileConfig({ cwd, mode, now });
  process.stdout.write(`[config-cmd] ${summarizeReconcile(result)}
`);
  const notable = result.findings.filter(
    (f) => f.status !== "ok" && f.status !== "user-override-kept"
  );
  for (const f of notable) {
    process.stdout.write(`  ${f.key}: ${f.status} \u2192 ${f.action}
`);
  }
  return 0;
}
function main2() {
  ensureStorageLayout(process.cwd(), { detectOnly: true });
  const parsed = parseArgs4(process.argv);
  if ("error" in parsed) {
    process.stdout.write(`[config-cmd] ERROR: ${parsed.error}
`);
    process.exit(1);
  }
  let exitCode;
  switch (parsed.subcommand) {
    case "set": {
      if (!parsed.key || parsed.rawValue === void 0 || !parsed.scope) {
        process.stdout.write("[config-cmd] ERROR: set requires <key> <value> --scope\n");
        process.exit(1);
      }
      exitCode = cmdSet(parsed.key, parsed.rawValue, parsed.scope, parsed.cwd);
      break;
    }
    case "role": {
      if (!parsed.roleAlias || parsed.rawValue === void 0 || !parsed.scope) {
        process.stdout.write(
          "[config-cmd] ERROR: role requires <host|advisory|adversarial> <host_id|null> --scope\n"
        );
        process.exit(1);
      }
      exitCode = cmdRole(parsed.roleAlias, parsed.rawValue, parsed.scope, parsed.cwd);
      break;
    }
    case "show": {
      if (!parsed.showSources && !parsed.showRender) {
        process.stdout.write(
          "[config-cmd] ERROR: show requires --sources or --render\n"
        );
        process.exit(1);
      }
      exitCode = 0;
      if (parsed.showSources) exitCode = cmdShowSources(parsed.cwd);
      if (exitCode === 0 && parsed.showRender) exitCode = cmdShowRender(parsed.cwd);
      break;
    }
    case "validate": {
      if (!parsed.validateEffective) {
        process.stdout.write(
          "[config-cmd] ERROR: validate requires --effective\n"
        );
        process.exit(1);
      }
      exitCode = cmdValidateEffective(parsed.cwd, parsed.selfBuild);
      break;
    }
    case "providers": {
      exitCode = cmdProvidersDetect(parsed.cwd);
      break;
    }
    case "update-mcp-hashes": {
      if (!parsed.scope) {
        process.stdout.write("[config-cmd] ERROR: update-mcp-hashes requires --scope workspace|project|local\n");
        process.exit(1);
      }
      exitCode = cmdUpdateMcpHashes(parsed.cwd, parsed.scope, parsed.toolsFile);
      break;
    }
    case "reconcile": {
      if (!parsed.reconcileMode) {
        process.stdout.write(
          `[config-cmd] ERROR: reconcile requires a mode \u2014 ${RECONCILE_MODES.join("|")}
`
        );
        process.exit(1);
      }
      exitCode = cmdReconcile(parsed.reconcileMode, parsed.cwd);
      break;
    }
    case "ui": {
      switch (parsed.uiVerb) {
        case "list":
          exitCode = cmdUiList(parsed.cwd, parsed.uiHost, parsed.uiGroup);
          break;
        case "sources":
          exitCode = cmdUiSources(parsed.cwd, parsed.uiHost, parsed.uiGroup);
          break;
        case "get":
          if (!parsed.key) {
            process.stdout.write("[config-cmd] ERROR: ui get requires <key>\n");
            process.exit(1);
          }
          exitCode = cmdUiGet(parsed.cwd, parsed.key, parsed.uiHost);
          break;
        case "set":
          if (!parsed.key || parsed.rawValue === void 0 || !parsed.scope) {
            process.stdout.write(
              "[config-cmd] ERROR: ui set requires <key> <value> --scope workspace|project|local\n"
            );
            process.exit(1);
          }
          exitCode = cmdUiSet(
            parsed.cwd,
            parsed.key,
            parsed.rawValue,
            parsed.scope,
            parsed.uiHost,
            parsed.uiConfirm
          );
          break;
        default:
          process.stdout.write(
            "[config-cmd] ERROR: ui requires a sub-verb \u2014 list|get|sources|set\n"
          );
          exitCode = 1;
      }
      break;
    }
    default: {
      process.stdout.write("[config-cmd] ERROR: unknown subcommand\n");
      exitCode = 1;
    }
  }
  process.exit(exitCode);
}
if (require.main === module) {
  main2();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CONFIG_SUBCOMMANDS,
  cmdProvidersDetect,
  cmdUiSet,
  cmdUpdateMcpHashes
});

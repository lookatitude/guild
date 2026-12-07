#!/usr/bin/env node
if (require.main === module) { const a = process.argv.slice(2), e = a.indexOf("--"); if ((e < 0 ? a : a.slice(0, e)).some((x) => x === "--help" || x === "-h")) { require("fs").writeSync(1, "usage: node runtime/scripts/validate-graph.js [--cwd <path>] [--in <path>] [--dry] [--print] [--force]\n       --cwd <path> --stdin\n"); process.exit(0); } }
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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
    function testImplicitResolving(state, str) {
      for (let index = 0, length = state.implicitTypes.length; index < length; index += 1) {
        const type = state.implicitTypes[index];
        if (type.resolve(str)) {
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

// scripts/learn/validate-graph.ts
var validate_graph_exports = {};
__export(validate_graph_exports, {
  KNOWLEDGE_GRAPH_V2: () => KNOWLEDGE_GRAPH_V2,
  checkDowngradeGuard: () => checkDowngradeGuard,
  isV2Input: () => isV2Input,
  isV2Result: () => isV2Result,
  validateWithDispatch: () => validateWithDispatch
});
module.exports = __toCommonJS(validate_graph_exports);
var fs18 = __toESM(require("fs"));
var path23 = __toESM(require("path"));

// scripts/learn/lib/paths.ts
var fs13 = __toESM(require("fs"));
var path18 = __toESM(require("path"));
var import_child_process = require("child_process");

// src/domains/state/storage/ensure-storage-layout.ts
var fs2 = __toESM(require("node:fs"));
var path3 = __toESM(require("node:path"));

// src/domains/state/storage/guild-root.ts
var fs = __toESM(require("node:fs"));
var path = __toESM(require("node:path"));
function resolveGuildRoot(startDir) {
  const resolvedStart = path.resolve(startDir);
  let current = resolvedStart;
  let nearestGuildDir = null;
  for (; ; ) {
    if (fs.existsSync(path.join(current, ".git"))) return current;
    if (nearestGuildDir === null) {
      const guildDir = path.join(current, ".guild");
      try {
        if (fs.existsSync(guildDir) && fs.statSync(guildDir).isDirectory()) nearestGuildDir = current;
      } catch {
      }
    }
    const parent = path.dirname(current);
    if (parent === current) return nearestGuildDir ?? resolvedStart;
    current = parent;
  }
}

// src/domains/state/storage/storage-roots.ts
var crypto = __toESM(require("node:crypto"));
var os = __toESM(require("node:os"));
var path2 = __toESM(require("node:path"));

// src/domains/state/io/env.ts
function processEnv() {
  return process.env;
}

// src/domains/state/storage/storage-roots.ts
var OVERRIDE_KEYS = {
  state: "GUILD_STATE_HOME",
  cache: "GUILD_CACHE_HOME",
  worktrees: "GUILD_WORKTREE_HOME",
  temp: "GUILD_TEMP_HOME"
};
var GUILD_NAMESPACE = "guild";
function platformStateRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path2.join(local, "Guild", "state") : path2.join(home, "AppData", "Local", "Guild", "state");
  }
  if (platform === "darwin") {
    return path2.join(home, "Library", "Application Support", "Guild", "state");
  }
  const xdg = env.XDG_STATE_HOME;
  return xdg ? path2.join(xdg, GUILD_NAMESPACE) : path2.join(home, ".local", "state", GUILD_NAMESPACE);
}
function platformCacheRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path2.join(local, "Guild", "cache") : path2.join(home, "AppData", "Local", "Guild", "cache");
  }
  if (platform === "darwin") {
    return path2.join(home, "Library", "Caches", "Guild");
  }
  const xdg = env.XDG_CACHE_HOME;
  return xdg ? path2.join(xdg, GUILD_NAMESPACE) : path2.join(home, ".cache", GUILD_NAMESPACE);
}
function guildRootId(activeRoot) {
  const abs = path2.resolve(activeRoot);
  const digest = crypto.createHash("sha256").update(abs).digest("hex").slice(0, 12);
  const base = path2.basename(abs).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "root";
  return `${base}-${digest}`;
}
var GUILD_DIR_NAME = ".guild";
function durableGuildDir(activeRoot) {
  return path2.join(activeRoot, ".guild");
}
function resolveStorageRoots(opts) {
  const env = opts.env ?? processEnv();
  const platform = opts.platform ?? process.platform;
  const home = opts.homedir ?? os.homedir();
  const tmp = opts.tmpdir ?? os.tmpdir();
  const activeRoot = path2.resolve(opts.activeRoot);
  const override = (key) => {
    const raw = env[OVERRIDE_KEYS[key]];
    return raw && raw.trim() ? path2.resolve(raw.trim()) : null;
  };
  const state = override("state") ?? platformStateRoot(platform, env, home);
  const cache = override("cache") ?? platformCacheRoot(platform, env, home);
  return {
    durable: durableGuildDir(activeRoot),
    state,
    cache,
    worktrees: override("worktrees") ?? path2.join(cache, "worktrees"),
    temp: override("temp") ?? path2.join(tmp, GUILD_NAMESPACE)
  };
}

// src/domains/state/storage/ensure-storage-layout.ts
var CURRENT_LAYOUT_VERSION = 3;
function markerPath(root) {
  return path3.join(root, ".guild", "storage-layout.json");
}
function detectLayout(cwd = process.cwd()) {
  const root = resolveGuildRoot(cwd);
  const marker = markerPath(root);
  if (!fs2.existsSync(path3.join(root, ".guild"))) {
    return { state: "absent", version: null, root, marker };
  }
  let version = null;
  try {
    const parsed = JSON.parse(fs2.readFileSync(marker, "utf8"));
    if (typeof parsed.storage_layout_version === "number") version = parsed.storage_layout_version;
  } catch {
    version = null;
  }
  if (version === null) return { state: "unmarked", version, root, marker };
  if (version === CURRENT_LAYOUT_VERSION) return { state: "current", version, root, marker };
  return { state: version > CURRENT_LAYOUT_VERSION ? "future" : "stale", version, root, marker };
}
var upgradeChunk = null;
function upgradeChain() {
  if (upgradeChunk === null) {
    const candidates2 = [
      path3.join(__dirname, "upgrade-chain.js"),
      // Source tree: the cold half is a runtime entry (it composes config and lifecycle).
      path3.join(__dirname, "..", "..", "..", "runtime", "cli", "upgrade-chain")
    ];
    const spec = candidates2.find((c) => fs2.existsSync(c) || fs2.existsSync(`${c}.ts`)) ?? candidates2[1];
    upgradeChunk = require(spec);
  }
  return upgradeChunk;
}
function ensureStorageLayout(cwd = process.cwd(), opts = {}) {
  const status = detectLayout(cwd);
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
  const after = detectLayout(cwd);
  return { ...after, upgrade: result };
}

// src/domains/kernel/module-registry/module-manifest.ts
var OWNED_INVENTORY_CATEGORIES = Object.freeze([
  "commands",
  "skills",
  "agents",
  "hooks",
  "mcp_servers",
  "scripts"
]);

// src/domains/kernel/collections/sealed-collections.ts
function regExpWritesLastIndex(re) {
  return re.global || re.sticky;
}
function freezeRegExpSafely(re) {
  if (regExpWritesLastIndex(re)) return false;
  Object.freeze(re);
  return true;
}
var SEALED_BRAND = /* @__PURE__ */ Symbol.for("guild.sealed_collection.v1");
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
function sealMap(entries, label = "this Map") {
  const inner = new Map(entries);
  const facade = {
    [SEALED_BRAND]: "map",
    size: inner.size,
    has: (key) => inner.has(key),
    get: (key) => inner.get(key),
    keys: () => inner.keys(),
    values: () => inner.values(),
    entries: () => inner.entries(),
    forEach: (callback, thisArg) => {
      inner.forEach((value, key) => callback.call(thisArg, value, key, facade));
    },
    [Symbol.iterator]: () => inner[Symbol.iterator](),
    set: refuseMutator(label, "set"),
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

// src/domains/kernel/module-registry/deep-import-allowlist.ts
var LEARN_SOURCE_BASIS = ["knowledge/publish/source-basis"];
var KTD29_DEEP_IMPORTS = sealMap(
  [
    // Tool-use hot paths read a write classifier and lane attribution; the full indexes would be evaluated per call.
    ["hooks/pre-tool-use.ts", ["config/capability/context-manager-contract", "telemetry/capture/lane-attribution"]],
    ["hooks/post-tool-use.ts", ["telemetry/capture/lane-attribution"]],
    ["src/runtime/hooks/lean-lead-guard.ts", ["telemetry/capture/lane-attribution"]],
    ["src/runtime/hooks/lifecycle-gate.ts", ["telemetry/capture/lane-attribution"]],
    // The capability-profile CLI reads two config defaults; the config index adds ~100 KB.
    ["scripts/capability-profile.ts", ["config/settings/config-defaults", "config/capability/candidate-surface", "config/capability/profile-emit", "config/capability/project-capability-profile", "state/storage/ensure-storage-layout"]],
    // K01 (CW-13): avoids pulling recall/harvest into learn runtime bundles.
    ["scripts/learn/k-stage-staleness.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
    ["scripts/learn/lib/ignore.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/lib/paths.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
    ["scripts/learn/lib/resolve-calls-ts.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/lib/tsconfig-chain.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/scan.ts", [...LEARN_SOURCE_BASIS, "state/storage/ensure-storage-layout"]],
    // K02 (CW-16): same bundle reason; staleness also reaches the freshness boundary.
    ["scripts/learn/staleness.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary", "knowledge/publish/publication-boundary"]],
    ["scripts/learn/lib/dependency-manifest.ts", LEARN_SOURCE_BASIS],
    ["scripts/learn/lib/dependency-invalidation.test.ts", ["knowledge/publish/source-basis", "knowledge/publish/freshness-boundary"]],
    ["scripts/learn/lib/source-basis.test.ts", ["knowledge/publish/source-basis", "knowledge/context/working-set"]],
    // K03 (CW-20): same bundle reason; learn writers publish through the generation store.
    // K04 (CW-25): same bundle reason; learn generations carry the decision refs.
    ["scripts/learn/lib/publish.ts", ["state/storage/ensure-storage-layout", "knowledge/publish/publication", "knowledge/publish/source-basis", "knowledge/write/decision-propagation", "kernel/collections/sealed-collections"]],
    ["scripts/learn/lib/publication-writers.test.ts", ["knowledge/publish/publication", "knowledge/write/decision-propagation"]],
    // Hooks and launch-path CLIs that reached scripts/lib directly before the
    // distribution move: the distribution barrel carries the release-conformance
    // evaluators, which must stay out of these bundles.
    ["hooks/update-check.ts", ["distribution/package/update-check"]],
    ["src/runtime/hooks/compatibility-skill-guard.ts", ["distribution/capability/compatibility-loader"]],
    ["src/runtime/cli/guild-run.ts", ["distribution/package/self-update", "distribution/package/update-check", "adapters/core/host-adapter-factory", "adapters/core/host-run-envelope"]],
    // The adapters barrel keeps the concrete per-host adapters out of every registry
    // consumer's bundle; only these launch-path CLIs reach the factory and contracts.
    ["src/runtime/cli/mixed-host-contracts.ts", ["adapters/core/mixed-host-contracts"]],
    ["src/runtime/cli/agent-team-launcher.ts", ["distribution/capability/definition-ref-for-dispatch"]],
    ["src/runtime/cli/agent-team-launcher-support.ts", ["distribution/capability/compatibility-loader", "distribution/capability/inline-specialist-identity", "distribution/capability/migration-evidence"]],
    ["src/runtime/cli/definition-ref-for-dispatch.ts", ["distribution/capability/definition-ref-for-dispatch"]],
    ["src/runtime/cli/task-cell-controller-cli.ts", ["distribution/capability/definition-ref-for-dispatch"]],
    // The lazy evidence chunk exists to keep the migration-evidence chain out of the
    // capability-profile bundle; the distribution barrel would pull it back in whole.
    ["src/runtime/cli/capability-profile-evidence.ts", ["distribution/capability/migration-evidence"]],
    // A04: only the packaged Stack entrypoints carry the v2 reader and its ~250KB contract
    // JSON; the lifecycle barrel is whole-required by other bundles, so it must not export them.
    // T04: the complete project read serves from the same packaged entry; telemetry's barrel stays
    // free of it for the same reason.
    // Author-plane v1→v2 migration tooling stays off the lifecycle barrel for the same reason.
    ["src/runtime/cli/stack-migration.ts", ["lifecycle/stack/stack-migration"]],
    ["src/runtime/cli/stack-migration.test.ts", ["lifecycle/stack/stack-migration"]],
    ["src/runtime/cli/stack-operations.ts", ["lifecycle/stack/stack-contract-reader", "lifecycle/stack/stack-contract-validator", "lifecycle/stack/stack-contract-reader-validator", "telemetry/dashboard/project-read-v2", "telemetry/dashboard/metric-series-v2"]],
    ["src/runtime/cli/stack-operations.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    // The stack validators carry ajv, which the lifecycle barrel must not pull into every bundle.
    ["src/runtime/cli/stack-qualify-host.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/run-continuation.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/e00-stack-profile-boundary-ta.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/run-lineage.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e00/support/close-check-proc.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/managed-node-process.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e2e/stack-p05.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/stack-p05.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/e2e/stack-a08-foundation.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/stack-managed.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    ["tests/stack/managed-claude-qualification.test.ts", ["lifecycle/stack/stack-contract-validator"]],
    // T01: the AT19/AT20 test drives the R01 records (lifecycle-internal) into the
    // trace capture, which stays off the telemetry index until activation.
    ["src/domains/lifecycle/runs/controller/trace-capture.test.ts", ["telemetry/capture/trace-capture-v3"]]
  ].map(([k, v]) => [k, frozenList(v)]),
  "KTD29_DEEP_IMPORTS"
);

// src/domains/kernel/yaml/yaml-loader.ts
var import_node_module = require("node:module");
var path5 = __toESM(require("node:path"));

// src/domains/kernel/bootstrap/plugin-root.ts
var fs3 = __toESM(require("node:fs"));
var path4 = __toESM(require("node:path"));
var PLUGIN_ROOT_MARKER = path4.join("runtime", "guild-mcp.js");
function findPluginRoot(fromDir) {
  let dir = path4.resolve(fromDir);
  for (; ; ) {
    if (fs3.existsSync(path4.join(dir, PLUGIN_ROOT_MARKER))) return dir;
    const parent = path4.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// src/domains/kernel/yaml/yaml-loader.ts
function pluginLocalScriptsRoots() {
  const own = findPluginRoot(__dirname);
  return [
    // The package this code shipped in, whatever the bundle depth (runtime/scripts).
    ...own === null ? [] : [path5.join(own, "scripts")],
    // The bundled agent-team hook layout (hooks/agent-team/dist) sits three
    // levels under plugin/.
    path5.resolve(__dirname, "..", "..", "..", "scripts"),
    // Bundled hook layout (hooks/dist) and src/adapters both sit two levels under.
    path5.resolve(__dirname, "..", "..", "scripts"),
    // Source TS layout (src/domains/kernel/yaml) and src/adapters/model-discovery.
    path5.resolve(__dirname, "..", "..", "..", "..", "scripts")
  ];
}
function tryScriptsRoot(scriptsRoot) {
  try {
    const requireFrom = (0, import_node_module.createRequire)(path5.join(scriptsRoot, "package.json"));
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
  const cwdRoot = path5.resolve(process.cwd(), "scripts");
  tried.push(cwdRoot);
  const api = tryScriptsRoot(cwdRoot);
  if (api) return api;
  throw new Error(
    `Guild needs the js-yaml package and could not resolve it. Fix: npm install --prefix <plugin-root>/scripts (roots tried: ${tried.join(", ")})`
  );
}

// src/domains/kernel/containment/path-containment.ts
var fs4 = __toESM(require("node:fs"));
var path6 = __toESM(require("node:path"));
var CONTAINMENT_REFUSAL_CODES = Object.freeze([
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
function isRefused(r) {
  return "code" in r;
}
function escapes(rel3) {
  return rel3 === ".." || rel3.startsWith(`..${path6.sep}`) || path6.isAbsolute(rel3);
}
function refuse(code, detail) {
  return Object.freeze({ contained: false, code, detail });
}
function hasParentSegment(p) {
  return p.split(/[\\/]/).includes("..");
}
function lstatOrNull(p) {
  try {
    return fs4.lstatSync(p);
  } catch {
    return null;
  }
}
function isWithin(child, parent) {
  const rel3 = path6.relative(parent, child);
  return rel3 === "" || !escapes(rel3);
}
function canonicalizeRealPath(p) {
  const abs = path6.resolve(p);
  let existing = abs;
  const tail = [];
  for (; ; ) {
    const st = lstatOrNull(existing);
    if (st !== null) {
      try {
        const real = fs4.realpathSync(existing);
        return tail.length ? path6.join(real, ...tail) : real;
      } catch {
      }
    }
    tail.unshift(path6.basename(existing));
    const parent = path6.dirname(existing);
    if (parent === existing) return abs;
    existing = parent;
  }
}
function checkContained(root, target, options = {}) {
  const policy = options.policy ?? "resolve";
  let realRoot3;
  try {
    realRoot3 = fs4.realpathSync(path6.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  const abs = path6.isAbsolute(target) ? path6.resolve(target) : path6.resolve(realRoot3, target);
  let probe = abs;
  let probeStat = null;
  for (; ; ) {
    probeStat = lstatOrNull(probe);
    if (probeStat !== null) break;
    const parent = path6.dirname(probe);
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
    realProbe = fs4.realpathSync(probe);
  } catch {
    return refuse(
      "dangling-symlink",
      `${probe} is a symlink that does not resolve; refusing to write through it`
    );
  }
  const rel3 = path6.relative(realRoot3, realProbe);
  if (rel3 !== "" && escapes(rel3)) {
    return refuse("outside-root", `${abs} resolves outside the project root (${realProbe})`);
  }
  if (policy === "physical") {
    const parsed = path6.parse(abs);
    let walk = parsed.root;
    for (const seg of abs.slice(parsed.root.length).split(path6.sep)) {
      if (seg === "" || seg === ".") continue;
      walk = path6.join(walk, seg);
      const st = lstatOrNull(walk);
      if (st === null || !st.isSymbolicLink()) continue;
      let segReal;
      try {
        segReal = fs4.realpathSync(walk);
      } catch {
        return refuse("dangling-symlink", `${walk} is a symlink that does not resolve`);
      }
      const segRel = path6.relative(realRoot3, segReal);
      const strictlyInside = segRel !== "" && !escapes(segRel);
      if (strictlyInside) {
        return refuse("physical-symlink", `refusing \u2014 symlinked path segment: ${walk}`);
      }
    }
  }
  const tail = path6.relative(probe, abs);
  const realPath = tail === "" ? realProbe : path6.join(realProbe, tail);
  return Object.freeze({ contained: true, realRoot: realRoot3, realPath });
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
    canonRoot = fs4.realpathSync(path6.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  const abs = path6.isAbsolute(target) ? path6.resolve(target) : path6.resolve(canonRoot, target);
  const dir = path6.dirname(abs);
  const pre = checkContained(root, dir, { policy: options.policy });
  if (isRefused(pre)) return pre;
  try {
    fs4.mkdirSync(dir, { recursive: true });
  } catch (err) {
    return refuse("mkdir-failed", `could not create ${dir}: ${err?.message ?? "unknown"}`);
  }
  const post = checkContained(root, abs, options);
  if (isRefused(post)) return post;
  let realDir;
  try {
    realDir = fs4.realpathSync(dir);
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

// src/domains/kernel/ports/tier-bus.ts
var BUS_TIERS = frozenList(["T0", "T1", "T2"]);
var LEAD_ROLE_IDS = frozenList(["team-lead", "lead", "orchestrator"]);
var TIER_BUS_CONTRACT = deepFreeze({
  tiers: BUS_TIERS,
  upward_envelopes: { T2: "guild.handoff.v2", T1: "guild.goal_status.v1" },
  lead_roles: LEAD_ROLE_IDS,
  tier_source: "the attempt record on disk, or the run's minted binding_ref \u2014 never the payload"
});

// src/domains/kernel/ids/reserved-identity-fields.ts
var RESERVED_IDENTITY_FIELDS = Object.freeze([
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

// src/domains/kernel/bootstrap/runtime-floor.ts
var NODE_FLOOR = Object.freeze({ major: 22, minor: 13 });
var RUNTIME_FLOOR_REQUIREMENT = `Node ${NODE_FLOOR.major}.${NODE_FLOOR.minor} or later, or Bun`;

// src/domains/kernel/ports/task-cell.ts
var TASK_CELL_STATES = Object.freeze([
  "declared",
  "instantiated",
  "ready",
  "assigned",
  "assignment_acknowledged",
  "running",
  "handoff_submitted",
  "handoff_validated",
  "handoff_accepted",
  "terminating",
  "terminated",
  "failed",
  "cancelled",
  "timed_out",
  "rejected"
]);
var TERMINAL_STATES = Object.freeze([
  "terminated",
  "failed",
  "cancelled",
  "timed_out",
  "rejected"
]);
var TERMINAL_SET = new Set(TERMINAL_STATES);
var LEGAL_TRANSITIONS = Object.freeze({
  declared: Object.freeze(["instantiated", "failed", "cancelled"]),
  instantiated: Object.freeze(["ready", "failed", "cancelled", "timed_out"]),
  ready: Object.freeze(["assigned", "failed", "cancelled", "timed_out"]),
  assigned: Object.freeze(["assignment_acknowledged", "failed", "cancelled", "timed_out"]),
  // The ack gate: `running` has exactly ONE inbound edge.
  assignment_acknowledged: Object.freeze(["running", "failed", "cancelled", "timed_out"]),
  running: Object.freeze(["handoff_submitted", "failed", "cancelled", "timed_out"]),
  handoff_submitted: Object.freeze(["handoff_validated", "rejected", "failed", "cancelled", "timed_out"]),
  handoff_validated: Object.freeze(["handoff_accepted", "rejected", "failed", "cancelled", "timed_out"]),
  // Only a durable acceptance record authorizes termination (D5). After
  // acceptance the ONLY legal path is `terminating -> terminated`; there is no
  // edge to `failed` — a post-acceptance teardown problem parks in
  // `terminating` for the reaper, it never terminal-fails the accepted work.
  handoff_accepted: Object.freeze(["terminating"]),
  // A failed teardown leaves the instance HERE, orphaned, for the reaper to
  // retry until it reaches `terminated`. `terminating` therefore has no
  // `failed` edge (the reaper never abandons an accepted instance to failed).
  terminating: Object.freeze(["terminated"]),
  terminated: Object.freeze([]),
  failed: Object.freeze([]),
  cancelled: Object.freeze([]),
  timed_out: Object.freeze([]),
  rejected: Object.freeze([])
});
var ACCEPTANCE_AUTHORITIES = Object.freeze([
  "deterministic_floor",
  "team_lead",
  "reviewer_cell"
]);

// src/domains/state/storage/storage-indexes.ts
var fs5 = __toESM(require("node:fs"));
var path9 = __toESM(require("node:path"));

// src/domains/state/storage/storage-policy.ts
var path7 = __toESM(require("node:path"));
var NON_DURABLE_CLASSES = sealSet(
  ["runtime", "cache", "managed-resource", "temporary"],
  "NON_DURABLE_CLASSES"
);
var DURABLE_CLASSES = sealSet(
  ["canonical", "durable-record"],
  "DURABLE_CLASSES"
);
var RESOURCE_CLASSES = Object.freeze([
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
var KTD16_FROZEN_PREFIXES = deepFreeze([
  "runs",
  "analysis",
  "recommendations"
]);
function isUnderDurable(abs, guildDir) {
  const rel3 = path7.relative(path7.resolve(guildDir), path7.resolve(abs));
  return rel3 === "" || !rel3.startsWith("..") && !path7.isAbsolute(rel3);
}
var StoragePlacementError = class extends Error {
  constructor(storageClass, resolvedPath, detail) {
    super(detail);
    this.storageClass = storageClass;
    this.resolvedPath = resolvedPath;
    this.name = "StoragePlacementError";
  }
  storageClass;
  resolvedPath;
};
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
var DURABLE_SUBTREES = deepFreeze({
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
  sources: path7.join("knowledge", "sources"),
  initiatives: "initiatives",
  /** KTD16 freeze. */
  runs: "runs",
  artifacts: "artifacts"
});

// src/domains/state/storage/storage-root-cache.ts
var path8 = __toESM(require("node:path"));
function guildRootCacheBase(roots, rootId) {
  return path8.join(roots.cache, "roots", rootId);
}

// src/domains/state/storage/storage-indexes.ts
function realRoot(cwd) {
  try {
    return fs5.realpathSync(cwd);
  } catch {
    return cwd;
  }
}
function readStorageLayoutVersion(root) {
  try {
    const doc = JSON.parse(fs5.readFileSync(path9.join(root, ".guild", "storage-layout.json"), "utf8"));
    return typeof doc.storage_layout_version === "number" ? doc.storage_layout_version : null;
  } catch {
    return null;
  }
}
function legacyIndexesDir(root) {
  return path9.join(root, ".guild", "indexes");
}
function knowledgeIndexesDir(root) {
  const v = readStorageLayoutVersion(root);
  if (v === null || v < 2) return legacyIndexesDir(root);
  const real = realRoot(root);
  const roots = resolveStorageRoots({ activeRoot: real });
  const abs = path9.join(guildRootCacheBase(roots, guildRootId(real)), "indexes");
  assertClassPlacement("cache", abs, roots.durable);
  return abs;
}
function indexesAreOffTree(root) {
  return knowledgeIndexesDir(root) !== legacyIndexesDir(root);
}
var TREE_PROBES = [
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
function knowledgeIndexesReadDir(root, probe = TREE_PROBES) {
  const primary = knowledgeIndexesDir(root);
  const legacy = legacyIndexesDir(root);
  const probes = typeof probe === "string" ? [probe] : probe;
  const has = (dir) => probes.some((n) => fs5.existsSync(path9.join(dir, n)));
  if (primary === legacy || has(primary)) return primary;
  return has(legacy) ? legacy : primary;
}
function knowledgeIndexReadPath(root, ...segments) {
  return path9.join(knowledgeIndexesReadDir(root), ...segments);
}

// src/domains/state/storage/lane-run-paths.ts
var LANE_SHARED_RUN_FILES = Object.freeze(["assumptions.md"]);

// src/domains/state/storage/storage-artifact-registry.ts
var STORAGE_ARTIFACT_REGISTRY = deepFreeze([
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
var BY_ID = new Map(STORAGE_ARTIFACT_REGISTRY.map((p) => [p.id, p]));

// src/domains/state/storage/storage-fs.ts
var fs6 = __toESM(require("node:fs"));
var path10 = __toESM(require("node:path"));
function lstatSafe(p) {
  try {
    return fs6.lstatSync(p);
  } catch {
    return null;
  }
}
function readdirSafe(dir) {
  try {
    return fs6.readdirSync(dir);
  } catch {
    return [];
  }
}
function resolveContainedRealDir(abs, root) {
  const st = lstatSafe(abs);
  if (!st || !st.isDirectory() || st.isSymbolicLink()) return null;
  let real;
  let realRoot3;
  try {
    real = fs6.realpathSync(abs);
    realRoot3 = fs6.realpathSync(root);
  } catch {
    return null;
  }
  const rel3 = path10.relative(realRoot3, real);
  if (rel3 === "" || rel3.startsWith("..") || path10.isAbsolute(rel3)) return null;
  return real;
}
function isContainedRealDir(abs, root) {
  return resolveContainedRealDir(abs, root) !== null;
}
function removeContainedTree(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return null;
  fs6.rmSync(real, { recursive: true, force: true });
  return real;
}
function removeContainedEmptyDir(abs, root) {
  const real = resolveContainedRealDir(abs, root);
  if (!real) return false;
  try {
    fs6.rmdirSync(real);
    return true;
  } catch {
    return false;
  }
}

// src/domains/state/storage/storage-layout.ts
var POLICY_CONFIG_FILES = Object.freeze({
  project: "config/project.json",
  workspace: "config/workspace.json"
});

// src/domains/state/migrations/layout-activation.ts
var LAYOUT_3_ACTIVATION = Object.freeze({ layout: 3, released: true });

// src/domains/state/storage/task-cell-layout.ts
var TASK_ASSIGNMENT_V2_FIELDS = Object.freeze([
  "schema_version",
  "run_id",
  "cell_id",
  "goal_id",
  "phase_id",
  "step_id",
  "team_id",
  "logical_task_id",
  "task_run_id",
  "attempt",
  "attempt_id",
  "previous_attempt_id",
  "retry_reason",
  "instance_id",
  "team_lead_instance_id",
  "lead_binding_id",
  "worker_role",
  "specialist_type_id",
  "specialist_type_version",
  "specialist_type_hash",
  "specialist_profile_id",
  "specialist_profile_hash",
  "context_bundle_id",
  "context_bundle_hash",
  "host_id",
  "adapter_id",
  "host_capabilities_hash",
  "objective",
  "non_goals",
  "scope_paths",
  "output_schema",
  "acceptance_tests",
  "dependencies",
  "projection",
  "autonomy_policy",
  "budgets",
  "deadline",
  "written_at",
  "assignment_path",
  "handoff_path",
  "heartbeat_path",
  "cancel_channel",
  "done_when"
]);

// src/domains/state/migrations/upgrade-glossary.ts
var GLOSSARY_FEEDSTOCK = `---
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

// src/domains/state/migrations/upgrade-journal.ts
var LOCK_STALE_MS = 15 * 60 * 1e3;

// src/domains/state/migrations/upgrade-steps.ts
var crypto2 = __toESM(require("node:crypto"));
var fs9 = __toESM(require("node:fs"));
var path13 = __toESM(require("node:path"));

// src/domains/state/migrations/upgrade-steps-v3.ts
var fs8 = __toESM(require("node:fs"));
var path12 = __toESM(require("node:path"));

// src/domains/state/migrations/layout-v3.ts
var fs7 = __toESM(require("node:fs"));
var path11 = __toESM(require("node:path"));
var LAYOUT_V3_TABLE = deepFreeze({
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
function classifyV3Entry(name) {
  return Object.prototype.hasOwnProperty.call(LAYOUT_V3_TABLE, name) ? LAYOUT_V3_TABLE[name] : null;
}
function unknownV3Entries(guildDir, known = []) {
  let names = [];
  try {
    names = fs7.readdirSync(guildDir);
  } catch {
    return [];
  }
  return names.filter((n) => !n.startsWith(".") && !known.includes(n) && classifyV3Entry(n) === null).sort();
}
var STANDARD_WIKI_DIRS = deepFreeze([
  "context",
  "standards",
  "products",
  "entities",
  "concepts",
  "decisions",
  "sources",
  "_archive"
]);
var WIKI_TYPE_MAP_SCHEMA = "guild.wiki_types.v1";
function wikiTypeMapPath(guildDir) {
  return path11.join(guildDir, "config", "wiki-types.json");
}
function readWikiTypeMap(guildDir) {
  try {
    const doc = JSON.parse(fs7.readFileSync(wikiTypeMapPath(guildDir), "utf8"));
    return Array.isArray(doc.folders) ? doc.folders.filter((f) => typeof f === "string") : [];
  } catch {
    return [];
  }
}
function unmappedWikiDirs(guildDir) {
  const wiki = path11.join(guildDir, "wiki");
  let entries = [];
  try {
    entries = fs7.readdirSync(wiki, { withFileTypes: true });
  } catch {
    return [];
  }
  const recorded = new Set(readWikiTypeMap(guildDir));
  return entries.filter((e) => e.isDirectory() && !e.name.startsWith(".") && !STANDARD_WIKI_DIRS.includes(e.name) && !recorded.has(e.name)).map((e) => e.name).sort();
}

// src/domains/state/migrations/upgrade-steps-v3.ts
function rel(ctx, abs) {
  return path12.relative(ctx.root, abs).split(path12.sep).join("/");
}
function readIfFile(abs) {
  const st = lstatSafe(abs);
  if (!st || !st.isFile()) return null;
  try {
    return fs8.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
var unknownReport = {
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
var LEGACY_LEFTOVERS_STEP = "v3-legacy-index-leftovers";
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
    const from = path12.join(src, name);
    const to = path12.join(dest, name);
    const st = lstatSafe(from);
    if (!st) continue;
    if (st.isDirectory()) copyMissing(from, to);
    else if (st.isFile() && !lstatSafe(to)) {
      fs8.mkdirSync(path12.dirname(to), { recursive: true });
      fs8.copyFileSync(from, to);
    }
  }
}
var legacyIndexLeftovers = {
  id: LEGACY_LEFTOVERS_STEP,
  cls: "safe-local",
  layout: 3,
  source: "layout 3 table (caches-out targets on a root stamped 2)",
  affects: [],
  apply(ctx) {
    const found = [];
    for (const name of ["indexes", "index.sqlite", "hosts"]) {
      const abs = path12.join(ctx.guildDir, name);
      if (!lstatSafe(abs)) continue;
      const home = liveHome(ctx, name);
      found.push({ name, abs, home, live: home === null || hasEntries(home) });
    }
    if (found.length === 0) return { status: "skipped", detail: `no index, sqlite or hosts copy left under ${GUILD_DIR_NAME}`, paths: [] };
    const describe = found.map((f) => `${GUILD_DIR_NAME}/${f.name} (${f.home === null ? "retired" : f.live ? "cache root holds the live data" : "moved to the cache root first"})`).join(", ");
    const paths = found.map((f) => rel(ctx, f.abs));
    if (ctx.dryRun) return { status: "completed", detail: `would remove after confirmation: ${describe}`, paths };
    if (!(ctx.confirmed ?? []).includes(LEGACY_LEFTOVERS_STEP)) {
      return {
        status: "blocked_confirm",
        detail: `derived copies still under .guild: ${describe}`,
        paths,
        question: `${LEGACY_LEFTOVERS_STEP} will remove ${describe}. These are rebuildable caches. Confirm with: guild config migrate --mode=migrate --confirm=${LEGACY_LEFTOVERS_STEP}`
      };
    }
    for (const f of found) {
      const st = lstatSafe(f.abs);
      if (st?.isDirectory()) {
        if (f.home !== null && !f.live) copyMissing(f.abs, f.home);
        removeContainedTree(f.abs, ctx.guildDir);
      } else {
        fs8.rmSync(f.abs, { force: true });
      }
    }
    return { status: "completed", detail: `removed ${describe}`, paths };
  }
};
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
var scaffoldPrune = {
  id: "v3-scaffold-prune",
  cls: "safe-local",
  layout: 3,
  source: "layout 3 table",
  affects: [],
  apply(ctx) {
    const removed = [];
    const kept = [];
    for (const sub of [["knowledge", "graph"], ["knowledge", "indexes"]]) {
      const abs = path12.join(ctx.guildDir, ...sub);
      if (!isContainedRealDir(abs, ctx.guildDir)) continue;
      if (readdirSafe(abs).length > 0) {
        kept.push(`${rel(ctx, abs)} (not empty)`);
        continue;
      }
      if (!ctx.dryRun) removeContainedEmptyDir(abs, ctx.guildDir);
      removed.push(rel(ctx, abs));
    }
    const recall = path12.join(ctx.guildDir, "memory", "recall-index.json");
    const text = readIfFile(recall);
    if (text !== null) {
      if (isRecallStub(text)) {
        if (!ctx.dryRun) fs8.rmSync(recall, { force: true });
        removed.push(rel(ctx, recall));
      } else kept.push(`${rel(ctx, recall)} (edited)`);
    }
    if (removed.length === 0) {
      return { status: "skipped", detail: kept.length > 0 ? `kept: ${kept.join(", ")}` : "no init stub left", paths: [] };
    }
    return { status: "completed", detail: `${ctx.dryRun ? "would remove" : "removed"} ${removed.join(", ")}${kept.length > 0 ? `; kept ${kept.join(", ")}` : ""}`, paths: removed };
  }
};
var RUN_SENTINELS = Object.freeze(["current-run-id", "runs/current-run-id"]);
var runIndex = {
  id: "v3-run-index",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (runs/)",
  affects: [`${GUILD_DIR_NAME}/current-run-id`, `${GUILD_DIR_NAME}/runs/current-run-id`],
  apply(ctx) {
    const sentinels = RUN_SENTINELS.map((r) => path12.join(ctx.guildDir, r)).filter((abs) => lstatSafe(abs)?.isFile());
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
    for (const abs of sentinels) fs8.rmSync(abs, { force: true });
    return {
      status: "completed",
      detail: `indexed ${result.written.length} run(s), ${result.legacy.length} record-less run(s) classed legacy, removed ${sentinels.length} sentinel(s); run files not rewritten`,
      paths
    };
  }
};
var toolsDir = {
  id: "v3-tools-dir",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (tools/)",
  affects: [`${GUILD_DIR_NAME}/tools`],
  apply(ctx) {
    const abs = path12.join(ctx.guildDir, "tools");
    if (lstatSafe(abs)?.isDirectory()) return { status: "skipped", detail: "tools/ exists", paths: [] };
    if (!ctx.dryRun) fs8.mkdirSync(abs, { recursive: true });
    return { status: "completed", detail: ctx.dryRun ? "would create tools/" : "created tools/", paths: [rel(ctx, abs)] };
  }
};
var wikiTypes = {
  id: "v3-wiki-types",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (wiki/)",
  affects: [`${GUILD_DIR_NAME}/config/wiki-types.json`],
  apply(ctx) {
    const missing = unmappedWikiDirs(ctx.guildDir);
    if (missing.length === 0) return { status: "skipped", detail: "every wiki folder is a standard type or recorded", paths: [] };
    const file = wikiTypeMapPath(ctx.guildDir);
    const folders = [.../* @__PURE__ */ new Set([...readWikiTypeMap(ctx.guildDir), ...missing])].sort();
    if (!ctx.dryRun) {
      fs8.mkdirSync(path12.dirname(file), { recursive: true });
      fs8.writeFileSync(file, `${JSON.stringify({ schema_version: WIKI_TYPE_MAP_SCHEMA, folders }, null, 2)}
`, "utf8");
    }
    return { status: "completed", detail: `${ctx.dryRun ? "would record" : "recorded"} wiki folder(s) ${missing.join(", ")} in the type map; nothing moved`, paths: [rel(ctx, file)] };
  }
};
var policyBlocks = {
  id: "v3-policy-blocks",
  cls: "durable",
  layout: 3,
  source: "layout 3 table (settings.json)",
  affects: [`${GUILD_DIR_NAME}/settings.json`],
  apply(ctx) {
    const blocks = ctx.policyBlocks;
    if (!blocks || Object.keys(blocks).length === 0) return { status: "skipped", detail: "no policy defaults provided", paths: [] };
    const file = path12.join(ctx.guildDir, "settings.json");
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
      fs8.writeFileSync(file, `${JSON.stringify(next, null, 2)}
`, "utf8");
    }
    return { status: "completed", detail: `${ctx.dryRun ? "would add" : "added"} policy block(s) ${added.join(", ")} with defaults`, paths: [rel(ctx, file)] };
  }
};
function layoutV3Violations(guildDir, policyBlockNames = []) {
  const errors = [];
  for (const name of ["indexes", "index.sqlite", "hosts", "current-run-id", "runs/current-run-id"]) {
    if (lstatSafe(path12.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name} is derived and still present`);
  }
  for (const name of ["loops", "workflows", LEGACY_VERSION_TREE]) {
    if (lstatSafe(path12.join(guildDir, name))) errors.push(`${GUILD_DIR_NAME}/${name}/ is retired and still present`);
  }
  if (!lstatSafe(path12.join(guildDir, "tools"))?.isDirectory()) errors.push(`${GUILD_DIR_NAME}/tools/ is missing`);
  for (const d of unmappedWikiDirs(guildDir)) errors.push(`wiki/${d}/ is neither a standard type folder nor in the type map`);
  if (policyBlockNames.length > 0) {
    let doc = {};
    try {
      doc = JSON.parse(fs8.readFileSync(path12.join(guildDir, "settings.json"), "utf8"));
    } catch {
      doc = {};
    }
    for (const k of policyBlockNames) if (!(k in doc)) errors.push(`settings.json has no ${k} block`);
  }
  return errors;
}
var validate = {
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
var V3_STEPS = Object.freeze([
  unknownReport,
  legacyIndexLeftovers,
  scaffoldPrune,
  runIndex,
  toolsDir,
  wikiTypes,
  policyBlocks,
  validate
]);

// src/domains/state/migrations/upgrade-steps.ts
var KNOWLEDGE_PREFIX = `${GUILD_DIR_NAME}/${DURABLE_SUBTREES.knowledge}`;
var DERIVED_PATTERNS = Object.freeze([
  /^indexes(\/|$)/,
  /^index\.sqlite$/,
  /^hosts(\/|$)/,
  /^current-run-id$/,
  /^agents\/registry\.yaml$/,
  /^skills\/registry\.yaml$/,
  /^bus\/\.lock$/,
  /(^|\/)\.tmp-[^/]+$/
]);
function classifyPath(relToGuild) {
  const rel3 = relToGuild.split(path13.sep).join("/");
  return DERIVED_PATTERNS.some((re) => re.test(rel3)) ? "derived" : "durable";
}
function rel2(ctx, abs) {
  return path13.relative(ctx.root, abs).split(path13.sep).join("/");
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
    return fs9.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
function writeFile(ctx, abs, text) {
  if (ctx.dryRun) return;
  fs9.mkdirSync(path13.dirname(abs), { recursive: true });
  fs9.writeFileSync(abs, text, "utf8");
}
function sha256(text) {
  return crypto2.createHash("sha256").update(text).digest("hex");
}
function filesUnder(dir, out = []) {
  for (const name of readdirSafe(dir)) {
    const abs = path13.join(dir, name);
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
var v1Content = {
  id: "v1-content",
  cls: "durable",
  layout: 2,
  source: "proposal \xA721.7",
  affects: [GUILD_DIR_NAME],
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
      paths: [GUILD_DIR_NAME]
    };
  }
};
var settingsPolicySplit = {
  id: "settings-policy-split",
  cls: "durable",
  layout: 2,
  source: "proposal \xA721.6",
  affects: [`${GUILD_DIR_NAME}/settings.json`, `${GUILD_DIR_NAME}/config`],
  apply(ctx) {
    const legacy = readIfFile2(path13.join(ctx.guildDir, "settings.json"));
    if (legacy === null) return { status: "skipped", detail: `no ${GUILD_DIR_NAME}/settings.json to split`, paths: [] };
    let parsed;
    try {
      parsed = JSON.parse(legacy);
    } catch {
      return { status: "skipped", detail: `${GUILD_DIR_NAME}/settings.json is not parseable JSON \u2014 preserved, not split`, paths: [] };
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
var PINNED_KEYS = /^(host|host_id|host_family|model|model_id|model_name|models)$/;
var TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}([Tt ].*)?$/;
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
      const wasNonEmptyMapping = isPlainObject(item) && Object.keys(item).length > 0;
      const next = expectedAfterStrip(item, cfg);
      if (wasNonEmptyMapping && isPlainObject(next) && Object.keys(next).length === 0) continue;
      out2.push(next);
    }
    return out2;
  }
  if (!isPlainObject(node)) return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (isIdentityEntry(key, void 0, value, cfg)) continue;
    out[key] = expectedAfterStrip(value, cfg);
  }
  return out;
}
function isPlainObject(v) {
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
  if (isPlainObject(a) || isPlainObject(b)) {
    if (!isPlainObject(a) || !isPlainObject(b)) return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(
      (k) => kb.includes(k) && sameData(a[k], b[k])
    );
  }
  return a === b;
}
var BLOCK_SCALAR = /:\s*[|>]([0-9]?)[+-]?\s*(#.*)?$/;
var MAP_ENTRY = /^(\s*)(?:(-)(\s+))?("[^"]*"|'[^']*'|[^\s#][^:]*?):(?:(\s+)(.*))?$/;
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
  const yaml = loadYamlApi();
  let doc;
  try {
    doc = yaml.load(text);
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
    after = yaml.load(next);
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
var ktd22Strip = {
  id: "ktd22-host-identity-strip",
  cls: "durable",
  layout: 2,
  source: "KTD22 / R38",
  affects: [`${GUILD_DIR_NAME}/initiatives`, `${GUILD_DIR_NAME}/team`, `${GUILD_DIR_NAME}/teams`],
  apply(ctx) {
    if (!ctx.policy) {
      return { status: "failed", detail: "no policy classifier injected; host/model pins left in place", paths: [] };
    }
    const cfg = ctx.policy;
    const roots = ["initiatives", "team", "teams"].map((d) => path13.join(ctx.guildDir, d));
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
var CACHE_TARGETS = Object.freeze(["indexes", "index.sqlite", "hosts"]);
var cachesOut = {
  id: "caches-out",
  cls: "safe-local",
  layout: 2,
  source: "proposal \xA721.11",
  affects: [],
  apply(ctx) {
    const removed = [];
    for (const name of CACHE_TARGETS) {
      const abs = path13.join(ctx.guildDir, name);
      const st = lstatSafe(abs);
      if (!st) continue;
      if (classifyPath(name) !== "derived") {
        return {
          status: "blocked_confirm",
          detail: `refusing to remove non-derived path ${GUILD_DIR_NAME}/${name}`,
          paths: [rel2(ctx, abs)],
          question: `caches-out wants to delete ${GUILD_DIR_NAME}/${name}, which is not classified derived. Delete it?`
        };
      }
      if (ctx.dryRun) {
        removed.push(rel2(ctx, abs));
        continue;
      }
      if (st.isDirectory()) {
        if (removeContainedTree(abs, ctx.guildDir) !== null) removed.push(rel2(ctx, abs));
      } else {
        fs9.rmSync(abs, { force: true });
        removed.push(rel2(ctx, abs));
      }
    }
    if (removed.length === 0) return { status: "skipped", detail: `no derived cache left under ${GUILD_DIR_NAME}`, paths: [] };
    return {
      status: "completed",
      detail: `removed ${removed.length} derived cache path(s); V2 rebuilds them on the platform cache root`,
      paths: removed
    };
  }
};
var TERMINAL_STATUSES = Object.freeze([
  "closed",
  "complete",
  "completed",
  "done",
  "failed",
  "aborted",
  "cancelled",
  "canceled"
]);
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
var closedRunReceipts = {
  id: "closed-run-receipts",
  cls: "durable",
  layout: 2,
  source: "proposal \xA721.10",
  affects: [`${GUILD_DIR_NAME}/runs`],
  apply(ctx) {
    const runsDir = path13.join(ctx.guildDir, "runs");
    if (!isContainedRealDir(runsDir, ctx.guildDir)) {
      return { status: "skipped", detail: `no ${GUILD_DIR_NAME}/runs tree`, paths: [] };
    }
    const written = [];
    let open = 0;
    for (const name of readdirSafe(runsDir)) {
      if (name.startsWith("_")) continue;
      const runDir = path13.join(runsDir, name);
      if (!isContainedRealDir(runDir, ctx.guildDir)) continue;
      const receipt = path13.join(runDir, "receipt.json");
      if (lstatSafe(receipt)) continue;
      const runYaml = readIfFile2(path13.join(runDir, "run.yaml"));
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
var currentRunIdRetire = {
  id: "current-run-id-retire",
  cls: "safe-local",
  layout: 2,
  source: "proposal \xA721.10",
  affects: [],
  apply(ctx) {
    const abs = path13.join(ctx.guildDir, "current-run-id");
    const text = readIfFile2(abs);
    if (text === null) return { status: "skipped", detail: "no current-run-id sentinel", paths: [] };
    const captured = text.trim();
    if (classifyPath("current-run-id") !== "derived") {
      return {
        status: "blocked_confirm",
        detail: "current-run-id is not classified derived",
        paths: [rel2(ctx, abs)],
        question: `current-run-id-retire wants to delete ${GUILD_DIR_NAME}/current-run-id. Delete it?`
      };
    }
    if (!ctx.dryRun) fs9.rmSync(abs, { force: true });
    return {
      status: "completed",
      detail: `captured run binding "${captured}" and retired the singleton sentinel; V2 writers never recreate it`,
      paths: [rel2(ctx, abs)]
    };
  }
};
var LEGACY_VERSION_TREE = "skill-versions";
var skillVersionsDelete = {
  id: "skill-versions-delete",
  cls: "safe-local",
  layout: 2,
  source: "proposal \xA721.12 / R60",
  affects: [],
  apply(ctx) {
    const dir = path13.join(ctx.guildDir, LEGACY_VERSION_TREE);
    if (!isContainedRealDir(dir, ctx.guildDir)) {
      return { status: "skipped", detail: `no leftover ${LEGACY_VERSION_TREE} tree`, paths: [] };
    }
    const snapshots = filesUnder(dir);
    if (snapshots.length === 0) {
      if (!ctx.dryRun) removeContainedTree(dir, ctx.guildDir);
      return { status: "completed", detail: `removed the empty ${LEGACY_VERSION_TREE} tree`, paths: [rel2(ctx, dir)] };
    }
    const live = /* @__PURE__ */ new Set();
    const skillsDir = path13.join(ctx.guildDir, "skills");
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
        question: `skill-versions-delete found ${unique.length} snapshot(s) under ${GUILD_DIR_NAME}/${LEGACY_VERSION_TREE}/ whose content is NOT in any live ${GUILD_DIR_NAME}/skills/** body, so they are not derived. Review them and either keep the tree or remove it yourself, then re-run \`config migrate --mode=migrate\`.`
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
var AUTHORED_REGISTRIES = Object.freeze(["loops/registry.yaml", "workflows/registry.yaml"]);
var DERIVED_REGISTRIES = Object.freeze(["agents/registry.yaml", "skills/registry.yaml"]);
var registryYamlRetire = {
  id: "registry-yaml-retire",
  cls: "durable",
  layout: 2,
  source: "KTD56 / R68",
  affects: [`${GUILD_DIR_NAME}/loops`, `${GUILD_DIR_NAME}/workflows`, `${GUILD_DIR_NAME}/agents/registry.yaml`, `${GUILD_DIR_NAME}/skills/registry.yaml`],
  apply(ctx) {
    const changed = [];
    for (const relPath of DERIVED_REGISTRIES) {
      const abs = path13.join(ctx.guildDir, relPath);
      if (!lstatSafe(abs)) continue;
      if (classifyPath(relPath) !== "derived") continue;
      if (!ctx.dryRun) fs9.rmSync(abs, { force: true });
      changed.push(rel2(ctx, abs));
    }
    for (const relPath of AUTHORED_REGISTRIES) {
      const abs = path13.join(ctx.guildDir, relPath);
      const text = readIfFile2(abs);
      if (text === null) continue;
      const target = path13.join(ctx.guildDir, "artifacts", "legacy", relPath.replace("/", "-"));
      if (lstatSafe(target)) {
        if (readIfFile2(target) !== text) {
          return {
            status: "blocked_confirm",
            detail: `${GUILD_DIR_NAME}/${relPath} differs from its preserved copy ${rel2(ctx, target)}`,
            paths: [rel2(ctx, abs), rel2(ctx, target)],
            question: `registry-yaml-retire found ${GUILD_DIR_NAME}/${relPath} and a different preserved copy at ${rel2(ctx, target)}. Keep which one?`
          };
        }
        if (!ctx.dryRun) fs9.rmSync(abs, { force: true });
        changed.push(`${rel2(ctx, abs)} (already preserved at ${rel2(ctx, target)})`);
        continue;
      }
      writeFile(ctx, target, text);
      if (!ctx.dryRun) fs9.rmSync(abs, { force: true });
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
var RETIRED_TREES_STEP = "v3-retired-trees";
var RETIRED_TREES = Object.freeze(["loops", "workflows", LEGACY_VERSION_TREE]);
var v3RetiredTrees = {
  id: RETIRED_TREES_STEP,
  cls: "durable",
  layout: 3,
  source: "KTD48 / KTD56 (layout 3 table)",
  affects: RETIRED_TREES.map((t) => `${GUILD_DIR_NAME}/${t}`),
  apply(ctx) {
    const trees = RETIRED_TREES.map((t) => ({ name: t, abs: path13.join(ctx.guildDir, t) })).filter((t) => lstatSafe(t.abs));
    if (trees.length === 0) return { status: "skipped", detail: "no retired tree left", paths: [] };
    const live = /* @__PURE__ */ new Set();
    const skillsDir = path13.join(ctx.guildDir, "skills");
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
          detail: `${GUILD_DIR_NAME}/${t.name} is not a plain directory`,
          paths: [rel2(ctx, t.abs)],
          question: `${RETIRED_TREES_STEP} found ${GUILD_DIR_NAME}/${t.name} as a link or file. Remove or move it yourself, then re-run \`config migrate --mode=migrate\`.`
        };
      }
      for (const abs of filesUnder(t.abs)) {
        const text = readIfFile2(abs);
        if (text === null) continue;
        if (t.name === LEGACY_VERSION_TREE && live.has(sha256(text))) {
          dropped += 1;
          continue;
        }
        const relPath = path13.relative(t.abs, abs).split(path13.sep).join("-");
        const to = path13.join(ctx.guildDir, "artifacts", "legacy", `${t.name}-${relPath}`);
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
    const names = trees.map((t) => `${GUILD_DIR_NAME}/${t.name}/`).join(", ");
    return {
      status: "completed",
      detail: `${ctx.dryRun ? "would remove" : "removed"} ${names}; ${keep.length} file(s) preserved under artifacts/legacy/, ${dropped} snapshot(s) matching a live skill body dropped`,
      paths: [...trees.map((t) => rel2(ctx, t.abs)), ...keep.map((k) => rel2(ctx, k.to))]
    };
  }
};
function withRetiredTrees(steps) {
  const at = steps.findIndex((st) => st.id === "v3-run-index");
  return [...steps.slice(0, at), v3RetiredTrees, ...steps.slice(at)];
}
var glossaryCreate = {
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
var UPGRADE_STEPS = deepFreeze([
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
var UPGRADE_STEP_IDS = Object.freeze(UPGRADE_STEPS.map((s) => s.id));

// src/domains/state/io/process-liveness.ts
var PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1e3);

// src/domains/state/storage/stable-lock.ts
var REPORTED_LOCK_REASONS = Object.freeze([
  "unknown-holder",
  "other-host",
  "no-identity",
  "stuck-breaker"
]);
var SLEEP_CELL = new Int32Array(new SharedArrayBuffer(4));

// src/domains/state/storage/run-write-guard.ts
var WRITES_ALLOWED_AFTER_CLOSE = sealSet([
  "run.yaml",
  "logs/v1.4-events.jsonl",
  "binding.json",
  "disposition.json",
  "logs/.lock",
  "logs/.lock.exclusion",
  "logs/.lock.exclusion.break"
], "WRITES_ALLOWED_AFTER_CLOSE");

// src/domains/state/storage/runtime-tree-guard.ts
var RUNTIME_SUBTREE_SEGMENTS = sealSet(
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

// src/domains/state/storage/run-kind.ts
var path14 = __toESM(require("node:path"));
var RUN_KIND_V2_MANIFEST_RELPATH = path14.join("lineage", "logical-run.json");

// src/domains/state/storage/init-scaffold-manifest.ts
var STANDARD_ROOT_FLOOR = deepFreeze([
  {
    path: `${GUILD_DIR_NAME}/guild.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: true,
    version: "guild.root.v1",
    description: "Guild root identity and kind (workspace or project)."
  },
  {
    path: `${GUILD_DIR_NAME}/init/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Holds per-run init records (.guild/init/<slug>.md). The dir is the requirement; the slug file is per-run."
  },
  {
    path: `${GUILD_DIR_NAME}/wiki/index.md`,
    kind: "file",
    source: "template",
    clobber: "never",
    repair_required: false,
    version: "guild.wiki_index.v1",
    lazy: true,
    description: "Wiki entrypoint; user-authored knowledge accretes here."
  },
  {
    path: `${GUILD_DIR_NAME}/knowledge/sources/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: 'Ingested source blobs \u2014 GuildStorage.definition("sources", <id>) (KTD47/R59). Replaces the retired raw tree.'
  },
  {
    path: `${GUILD_DIR_NAME}/config/project.json`,
    kind: "file",
    source: "generated",
    clobber: "reconcile-only",
    repair_required: true,
    version: "guild.policy_config.v1",
    description: "Project POLICY config \u2014 the closed key set only (KTD22). Host family, host id, and concrete model names are refused here at write AND at read; they are session state on the run record."
  },
  {
    path: `${GUILD_DIR_NAME}/settings.json`,
    kind: "file",
    source: "generated",
    clobber: "reconcile-only",
    repair_required: true,
    version: "guild.settings.v2",
    description: "Project settings. ONLY config reconcile/sync/repair + scoped write APIs may change it (never init/repair wholesale)."
  },
  {
    path: `${GUILD_DIR_NAME}/knowledge/candidates/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Human-gated knowledge promotion candidates."
  },
  {
    path: `${GUILD_DIR_NAME}/memory/summaries/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Durable summarized memory promoted from runs."
  },
  {
    path: `${GUILD_DIR_NAME}/memory/lessons/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Reusable lessons promoted from reflections and run analysis."
  },
  {
    path: `${GUILD_DIR_NAME}/initiatives/active/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Active initiative records."
  },
  {
    path: `${GUILD_DIR_NAME}/initiatives/archived/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Archived initiative records."
  },
  {
    path: `${GUILD_DIR_NAME}/initiatives/registry.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.initiatives_registry.v1",
    lazy: true,
    description: "Initiative registry for this Guild root."
  },
  {
    path: `${GUILD_DIR_NAME}/runs/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Run records and replay evidence."
  },
  {
    path: `${GUILD_DIR_NAME}/teams/registry.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.teams_registry.v1",
    lazy: true,
    description: "Reusable team composition registry."
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/reports/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Shared reports not yet promoted to wiki/memory."
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/audits/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Shared audit outputs."
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/handoffs/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Shared handoff artifacts."
  },
  {
    path: `${GUILD_DIR_NAME}/artifacts/generated/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Generated artifacts reviewed for sharing."
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Workspace relationship files; inert for standalone projects."
  },
  {
    path: `${GUILD_DIR_NAME}/tools/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Project tool definitions (tool.yaml + script), run by guild tool run after approval."
  },
  {
    path: `${GUILD_DIR_NAME}/programs/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Multi-wave program manifests (programs/<slug>/manifest.json)."
  }
]);
var WORKSPACE_EXTRAS = deepFreeze([
  {
    path: `${GUILD_DIR_NAME}/config/workspace.json`,
    kind: "file",
    source: "generated",
    clobber: "reconcile-only",
    repair_required: true,
    version: "guild.policy_config.v1",
    description: "Workspace POLICY config \u2014 the closed key set only (KTD22), inherited by children. Host and model identity are refused here; they are bound per session on the run record."
  },
  {
    path: `${GUILD_DIR_NAME}/workspace.json`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: true,
    version: "guild.workspace.v1",
    description: "Workspace federation manifest. Its presence + is_workspace:true is what makes this root a workspace_root."
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/workspace.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: true,
    version: "guild.workspace_root.v1",
    description: "Human-readable workspace root descriptor."
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/children.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.workspace_children.v1",
    lazy: true,
    description: "Workspace child project registry."
  },
  {
    path: `${GUILD_DIR_NAME}/workspace/relationships.yaml`,
    kind: "file",
    source: "generated",
    clobber: "never",
    repair_required: false,
    version: "guild.workspace_relationships.v1",
    lazy: true,
    description: "Cross-project relationship and release-coupling registry."
  },
  {
    path: `${GUILD_DIR_NAME}/workspace-knowledge/`,
    kind: "dir",
    source: "empty-dir",
    clobber: "never",
    repair_required: false,
    lazy: true,
    description: "Cross-project coordination knowledge (workspace-only)."
  }
]);
var singleProject = Object.freeze([...STANDARD_ROOT_FLOOR]);
var workspaceRoot = Object.freeze([...STANDARD_ROOT_FLOOR, ...WORKSPACE_EXTRAS]);
var repairRequired = Object.freeze(
  STANDARD_ROOT_FLOOR.filter((e) => e.repair_required)
);

// src/domains/state/storage/durable-once.ts
var MAX_RECORD_BYTES = 1 << 20;

// src/domains/knowledge/publish/source-basis.ts
var crypto3 = __toESM(require("node:crypto"));
var import_node_child_process = require("node:child_process");
var fs10 = __toESM(require("node:fs"));
var path15 = __toESM(require("node:path"));
function canonicalJson2(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonicalJson: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson2).join(",")}]`;
  if (typeof value === "object") {
    const obj = value;
    const keys = Object.keys(obj).filter((k) => obj[k] !== void 0).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson2(obj[k])}`).join(",")}}`;
  }
  throw new Error(`canonicalJson: unsupported ${typeof value}`);
}
function basisDigest(value) {
  return `sha256:${crypto3.createHash("sha256").update(canonicalJson2(value), "utf8").digest("hex")}`;
}
function bytesDigest(bytes) {
  return `sha256:${crypto3.createHash("sha256").update(bytes).digest("hex")}`;
}
function realRoot2(root) {
  try {
    return fs10.realpathSync(root);
  } catch {
    return path15.resolve(root);
  }
}
function sourceWorktreeId(root) {
  return `worktree-${crypto3.createHash("sha256").update(realRoot2(root), "utf8").digest("hex").slice(0, 32)}`;
}
function git(cwd, args) {
  try {
    return (0, import_node_child_process.execFileSync)("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}
function resolveSourceWorktreeRoot(cwd) {
  const top = git(cwd, ["rev-parse", "--show-toplevel"])?.trim();
  return realRoot2(top ? top : cwd);
}
var OID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
function probeWorktree(cwd) {
  const lines = git(cwd, ["rev-parse", "--show-toplevel", "HEAD", "HEAD^{tree}"])?.split("\n");
  if (lines && lines.length === 4 && lines[3] === "" && lines[0] && OID.test(lines[1]) && OID.test(lines[2])) {
    return { root: realRoot2(lines[0]), commit: lines[1], tree: lines[2] };
  }
  const root = resolveSourceWorktreeRoot(cwd);
  const commit = git(root, ["rev-parse", "--verify", "-q", "HEAD"])?.trim() || null;
  const tree = commit ? git(root, ["rev-parse", `${commit}^{tree}`])?.trim() || null : null;
  return { root, commit, tree };
}
function readWorktreeEntry(root, rel3) {
  if (path15.isAbsolute(rel3) || rel3.includes("\\")) return { kind: "refused" };
  const segs = rel3.split("/");
  if (segs.some((seg) => seg === "" || seg === "." || seg === "..")) return { kind: "refused" };
  let cur = root;
  for (let i = 0; i < segs.length; i++) {
    cur = path15.join(cur, segs[i]);
    let st;
    try {
      st = fs10.lstatSync(cur);
    } catch {
      return { kind: "absent" };
    }
    const last = i === segs.length - 1;
    if (st.isSymbolicLink()) return last ? { kind: "symlink", target: fs10.readlinkSync(cur) } : { kind: "refused" };
    if (!last && !st.isDirectory()) return { kind: "absent" };
    if (last) return st.isFile() ? { kind: "file", bytes: fs10.readFileSync(cur) } : { kind: "refused" };
  }
  return { kind: "refused" };
}
function readContainedFile(root, rel3) {
  const e = readWorktreeEntry(root, rel3);
  return e.kind === "file" ? e.bytes : null;
}
function gitBlobOid(e, algo) {
  const body = e.kind === "file" ? e.bytes : e.kind === "symlink" ? Buffer.from(e.target, "utf8") : null;
  if (!body) return null;
  const oid = crypto3.createHash(algo).update(`blob ${body.length}\0`).update(body).digest("hex");
  return { mode: e.kind === "symlink" ? "link" : "blob", oid };
}
var headEntriesCache = /* @__PURE__ */ new Map();
var HEAD_ENTRIES_CACHE_MAX = 8;
function headEntries(root, commit) {
  if (!commit) return /* @__PURE__ */ new Map();
  const key = `${root}\0${commit}`;
  const hit = headEntriesCache.get(key);
  if (hit) return hit;
  const map = /* @__PURE__ */ new Map();
  const out = git(root, ["ls-tree", "-r", "-z", "--full-tree", commit]);
  if (out === null) return map;
  for (const rec of out.split("\0")) {
    const tab = rec.indexOf("	");
    if (tab < 0) continue;
    const p = rec.slice(tab + 1);
    const [mode, , oid] = rec.slice(0, tab).split(" ");
    map.set(p, { mode: mode === "120000" ? "link" : mode.startsWith("100") ? "blob" : "other", oid });
  }
  if (headEntriesCache.size >= HEAD_ENTRIES_CACHE_MAX) headEntriesCache.delete(headEntriesCache.keys().next().value);
  headEntriesCache.set(key, map);
  return map;
}
var BasisDeadlineExceeded = class extends Error {
  constructor() {
    super("source basis: time budget exceeded");
    this.name = "BasisDeadlineExceeded";
  }
};
function computeSourceBasis(input) {
  const { root, commit, tree: treeOid } = input.probe ?? probeWorktree(input.sourceRoot);
  const algo = commit?.length === 64 ? "sha256" : "sha1";
  const head = headEntries(root, commit);
  const overdue = input.deadline === void 0 ? () => false : () => Date.now() >= input.deadline;
  const inventory = [];
  const dirty = [];
  for (const rel3 of [...new Set(input.files)].sort()) {
    if (overdue()) throw new BasisDeadlineExceeded();
    const e = readWorktreeEntry(root, rel3);
    if (e.kind !== "file") continue;
    const sha3 = bytesDigest(e.bytes);
    inventory.push({ path: rel3, sha256: sha3 });
    const h = head.get(rel3);
    const w = gitBlobOid(e, algo);
    if (!h || h.mode !== w.mode || h.oid !== w.oid) dirty.push({ path: rel3, sha256: sha3 });
  }
  const scanned = new Set(inventory.map((e) => e.path));
  for (const rel3 of head.keys()) {
    if (scanned.has(rel3) || !input.inScope(rel3)) continue;
    const kind = readWorktreeEntry(root, rel3).kind;
    if (kind === "absent" || kind === "refused") dirty.push({ path: rel3, sha256: null });
  }
  dirty.sort((x, y) => x.path < y.path ? -1 : x.path > y.path ? 1 : 0);
  const resolverUnresolved = [...new Set(input.resolverUnresolved ?? [])].sort();
  const resolverInputs = {};
  for (const rel3 of [...new Set(input.resolverInputs ?? [])].sort()) {
    const e = readWorktreeEntry(root, rel3);
    resolverInputs[rel3] = e.kind === "file" ? bytesDigest(e.bytes) : null;
  }
  if (overdue()) throw new BasisDeadlineExceeded();
  const basis = {
    commit,
    tree: basisDigest({ git_tree: treeOid }),
    dirty_blob_manifest: basisDigest(dirty),
    file_inventory: basisDigest(inventory),
    resolver_policy: basisDigest({ policy: input.resolverPolicy, inputs: resolverInputs, unresolved: resolverUnresolved }),
    scan_policy: basisDigest(input.scanPolicy),
    source_worktree_id: sourceWorktreeId(root)
  };
  return { source_root: root, basis, source_basis_hash: basisDigest(basis), inventory, dirty, resolver_unresolved: resolverUnresolved };
}
function freshnessFor(published, observed) {
  if (!observed) return "unknown";
  if (basisDigest(published.basis) !== published.source_basis_hash) return "unknown";
  if (basisDigest(observed.basis) !== observed.source_basis_hash) return "unknown";
  if (published.basis.source_worktree_id !== observed.basis.source_worktree_id) return "unknown";
  if (published.resolver_unresolved?.length || observed.resolver_unresolved?.length) return "unknown";
  return published.source_basis_hash === observed.source_basis_hash ? "current_for_basis" : "stale";
}

// scripts/learn/lib/ignore.ts
var DEFAULT_IGNORE_PATTERNS = Object.freeze([
  "node_modules/",
  ".git/",
  "vendor/",
  "venv/",
  ".venv/",
  "__pycache__/",
  // Guild derived-index dir is never itself indexed (derived, rebuildable).
  // Any external/forked plugin's dotfolder is excluded by the user's
  // .guildignore, not hardcoded here (keeps the engine free of external refs).
  ".guild/",
  "dist/",
  "build/",
  "out/",
  "coverage/",
  ".next/",
  ".cache/",
  ".turbo/",
  "target/",
  "obj/",
  // Generated module-resource mirrors (src/modules/<id>/resources/**) are
  // byte-for-byte copies of first-party source (scripts/**, hooks/**) produced by
  // sync:module-resources for host packaging — exactly like dist/. Indexing them
  // duplicates every mirrored node (~31% of the graph) and makes each source file
  // look like it has an exact clone. Exclude the generated tree; the canonical
  // source is indexed from its real path.
  "src/modules/*/resources/",
  // Test directories and fixtures are not first-party knowledge — they must be
  // excluded from the cost-gate corpus AND from knowledge discovery so the two
  // share one policy (L13-fix BLOCKER 2 / L17 residual). Without `tests/` the
  // L12 re-run produced 43 nodes sourced from plugin tests/ (boundary, evolve,
  // shadow, wiki-lint READMEs + workspace/_fixtures.ts). These dir patterns use
  // trailing-slash (dirOnly) matching — same as fixtures/ — so they prune whole
  // subtrees, not just files with those names.
  "tests/",
  "test/",
  "__tests__/",
  "fixtures/",
  "testdata/",
  "__fixtures__/",
  "*.lock",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "*.png",
  "*.jpg",
  "*.jpeg",
  "*.gif",
  "*.svg",
  "*.ico",
  "*.woff",
  "*.woff2",
  "*.ttf",
  "*.eot",
  "*.mp3",
  "*.mp4",
  "*.pdf",
  "*.zip",
  "*.tar",
  "*.gz",
  "*.min.js",
  "*.min.css",
  "*.map",
  "*.generated.*",
  ".idea/",
  ".vscode/",
  "LICENSE",
  ".gitignore",
  ".editorconfig",
  ".prettierrc",
  ".eslintrc*",
  "*.log"
]);
function globToRegExp(pattern) {
  let p = pattern;
  const dirOnly = p.endsWith("/");
  if (dirOnly) p = p.slice(0, -1);
  const anchored = p.startsWith("/");
  if (anchored) p = p.slice(1);
  const hasSlash = p.includes("/");
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "*") {
      if (p[i + 1] === "*") {
        re += "(?:.*)";
        i++;
        if (p[i + 1] === "/") i++;
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if ("\\^$.|+()[]{}".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  let body;
  if (hasSlash || anchored) {
    body = "^" + re + (dirOnly ? "(?:/.*)?$" : "(?:/.*)?$");
  } else {
    body = "(?:^|/)" + re + (dirOnly ? "(?:/.*)?$" : "(?:/.*)?$");
  }
  return { source: body, dirOnly };
}
function compile(patterns) {
  const rules = [];
  for (const raw of patterns) {
    const line = raw.replace(/\r$/, "");
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    let body = trimmed;
    const negated = body.startsWith("!");
    if (negated) body = body.slice(1);
    const { source, dirOnly } = globToRegExp(body);
    rules.push({ re: new RegExp(source), negated, dirOnly });
  }
  return rules;
}
function createIgnoreFilter(projectRoot) {
  const patterns = [...DEFAULT_IGNORE_PATTERNS];
  const rootIgnore = readContainedFile(projectRoot, ".guildignore");
  if (rootIgnore) {
    patterns.push(...rootIgnore.toString("utf-8").split("\n"));
  }
  const rules = compile(patterns);
  return {
    isIgnored(relativePath) {
      const rel3 = relativePath.replace(/\\/g, "/").replace(/^\.\//, "");
      let ignored = false;
      for (const rule of rules) {
        if (rule.re.test(rel3)) ignored = !rule.negated;
      }
      return ignored;
    }
  };
}

// scripts/learn/lib/walk.ts
var fs11 = __toESM(require("fs"));
var path16 = __toESM(require("path"));
function registeredSubGuildPaths(repoRoot) {
  const out = /* @__PURE__ */ new Set();
  let manifest;
  try {
    manifest = JSON.parse(fs11.readFileSync(path16.join(durableGuildDir(repoRoot), "workspace.json"), "utf8"));
  } catch {
    return out;
  }
  if (manifest === null || typeof manifest !== "object" || manifest.is_workspace !== true || !Array.isArray(manifest.sub_guilds)) return out;
  for (const sg of manifest.sub_guilds) {
    const p = sg?.path;
    if (typeof p === "string" && p !== "" && p !== "." && p !== ".." && !/[\\/]/.test(p)) out.add(p);
  }
  return out;
}
function walkRepo(repoRoot, maxFiles = 2e4) {
  const filter = createIgnoreFilter(repoRoot);
  const subGuilds = registeredSubGuildPaths(repoRoot);
  const out = [];
  let truncated = false;
  const unreadable = [];
  const unsupported = [];
  const visit = (absDir) => {
    if (truncated) return;
    let entries;
    try {
      entries = fs11.readdirSync(absDir, { withFileTypes: true });
    } catch {
      unreadable.push(path16.relative(repoRoot, absDir).replace(/\\/g, "/"));
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const abs = path16.join(absDir, e.name);
      if (path16.sep === "/" && e.name.includes("\\") || e.name.includes("\uFFFD")) {
        unsupported.push(path16.relative(repoRoot, abs));
        continue;
      }
      const rel3 = path16.relative(repoRoot, abs).replace(/\\/g, "/");
      if (e.isDirectory()) {
        if (subGuilds.has(rel3)) continue;
        if (filter.isIgnored(rel3) || filter.isIgnored(rel3 + "/")) continue;
        visit(abs);
      } else if (e.isFile()) {
        if (filter.isIgnored(rel3)) continue;
        if (out.length >= maxFiles) {
          truncated = true;
          return;
        }
        out.push(rel3);
      }
    }
  };
  visit(repoRoot);
  out.sort();
  return { files: out, filter, truncated, unreadable: unreadable.sort(), unsupported: unsupported.sort() };
}

// scripts/learn/lib/tsconfig-chain.ts
var fs12 = __toESM(require("fs"));
var path17 = __toESM(require("path"));
var TSCONFIG_MAX_DEPTH = 8;
var LINE_BREAK = /[\n\r\u2028\u2029]/;
function parseJsonc(text) {
  const src = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  let noComments = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === "\\" ? 2 : 1;
      if (j >= src.length) throw new SyntaxError("parseJsonc: unterminated string");
      noComments += src.slice(i, j + 1);
      i = j;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && !LINE_BREAK.test(src[i])) i++;
      noComments += "\n";
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) throw new SyntaxError("parseJsonc: unterminated block comment");
      noComments += " ";
      i = end + 1;
    } else {
      noComments += c;
    }
  }
  let out = "";
  for (let i = 0; i < noComments.length; i++) {
    const c = noComments[i];
    if (c === '"') {
      let j = i + 1;
      while (j < noComments.length && noComments[j] !== '"') j += noComments[j] === "\\" ? 2 : 1;
      out += noComments.slice(i, j + 1);
      i = j;
      continue;
    }
    if (c === ",") {
      let k = i + 1;
      while (k < noComments.length && /\s/.test(noComments[k])) k++;
      if (noComments[k] === "}" || noComments[k] === "]") continue;
    }
    out += c;
  }
  return JSON.parse(out);
}
function contained(root, abs) {
  const rel3 = path17.relative(root, abs);
  if (rel3 === "" || rel3.startsWith("..") || path17.isAbsolute(rel3)) return null;
  return rel3.split(path17.sep).join("/");
}
function isAbsentError(err) {
  const code = err?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}
function entryPresent(root, rel3) {
  try {
    fs12.lstatSync(path17.join(root, rel3));
    return true;
  } catch (err) {
    return !isAbsentError(err);
  }
}
function presentNonDirectory(root, rel3) {
  try {
    return !fs12.lstatSync(path17.join(root, rel3)).isDirectory();
  } catch (err) {
    return !isAbsentError(err);
  }
}
function readJson(root, rel3) {
  const bytes = readContainedFile(root, rel3);
  if (!bytes) return null;
  try {
    const v = parseJsonc(bytes.toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function candidates(root, fromRel, spec, probed, refuse2) {
  const fromDir = path17.join(root, path17.posix.dirname(fromRel));
  const withJson = (p) => p.endsWith(".json") ? [p] : [p, `${p}.json`];
  if (spec.startsWith("./") || spec.startsWith("../") || path17.isAbsolute(spec)) {
    const rels = withJson(path17.resolve(fromDir, spec)).map((abs) => contained(root, abs));
    return rels.every((r) => r === null) ? "escape" : rels.filter((r) => r !== null);
  }
  const out = [];
  const push = (abs) => {
    const rel3 = contained(root, abs);
    if (rel3) out.push(rel3);
  };
  for (let dir = fromDir; ; dir = path17.dirname(dir)) {
    const base = path17.join(dir, "node_modules", spec);
    for (const abs of withJson(base)) push(abs);
    const pkgRel = contained(root, path17.join(base, "package.json"));
    if (pkgRel) probed.add(pkgRel);
    const pkg = pkgRel ? readJson(root, pkgRel) : null;
    if (pkgRel && !pkg && entryPresent(root, pkgRel)) refuse2(`${pkgRel}: not a contained, parseable regular file`);
    if (pkg && pkg.tsconfig !== void 0) {
      if (typeof pkg.tsconfig !== "string") refuse2(`${pkgRel}: tsconfig field is not a string`);
      else if (contained(root, path17.join(base, pkg.tsconfig)) === null) refuse2(`${pkgRel}: tsconfig ${pkg.tsconfig} outside worktree`);
      else push(path17.join(base, pkg.tsconfig));
    }
    push(path17.join(base, "tsconfig.json"));
    if (contained(root, dir) === null) break;
  }
  return out;
}
function loadTsconfigChain(root, rootConfig = "tsconfig.json") {
  const hops = [];
  const unresolved = [];
  const probedSet = /* @__PURE__ */ new Set();
  const done = () => ({ hops, unresolved, probed: [...probedSet].sort() });
  const byPath = /* @__PURE__ */ new Map();
  probedSet.add(rootConfig);
  if (!entryPresent(root, rootConfig)) return done();
  if (!readContainedFile(root, rootConfig)) {
    unresolved.push(`${rootConfig}: not a contained regular file`);
    return done();
  }
  const first = readJson(root, rootConfig);
  if (!first) {
    unresolved.push(`${rootConfig}: unparseable`);
    return done();
  }
  const top = { path: rootConfig, json: first, parents: [] };
  hops.push(top);
  byPath.set(rootConfig, top);
  const visit = (from, stack) => {
    const ext = from.json.extends;
    const specs = typeof ext === "string" ? [ext] : Array.isArray(ext) ? ext.filter((s) => typeof s === "string") : [];
    for (const spec of specs) {
      const tag = `${from.path} -> ${spec}`;
      if (stack.size > TSCONFIG_MAX_DEPTH) {
        unresolved.push(`${tag}: depth>${TSCONFIG_MAX_DEPTH}`);
        continue;
      }
      const refused = [];
      const cands = candidates(root, from.path, spec, probedSet, (why) => refused.push(why));
      if (refused.length) {
        for (const why of refused) unresolved.push(`${tag}: ${why}`);
        continue;
      }
      if (cands === "escape") {
        unresolved.push(`${tag}: outside worktree`);
        continue;
      }
      let hit;
      let refusedHit;
      for (const rel3 of cands) {
        probedSet.add(rel3);
        if (readContainedFile(root, rel3) !== null) {
          hit = rel3;
          break;
        }
        if (presentNonDirectory(root, rel3)) {
          refusedHit = rel3;
          break;
        }
      }
      if (refusedHit) {
        unresolved.push(`${tag}: not a contained regular file`);
        continue;
      }
      if (!hit) {
        unresolved.push(`${tag}: not a contained regular file`);
        continue;
      }
      if (stack.has(hit)) {
        unresolved.push(`${tag}: cycle`);
        continue;
      }
      let hop = byPath.get(hit);
      if (!hop) {
        const json = readJson(root, hit);
        if (!json) {
          unresolved.push(`${tag}: unparseable`);
          continue;
        }
        hop = { path: hit, json, parents: [] };
        byPath.set(hit, hop);
        hops.push(hop);
        visit(hop, /* @__PURE__ */ new Set([...stack, hit]));
      }
      from.parents.push(hop);
    }
  };
  visit(top, /* @__PURE__ */ new Set([rootConfig]));
  return done();
}

// scripts/learn/lib/paths.ts
function parseCwd(argv) {
  return parseFlag(argv, "cwd") ?? process.env["GUILD_CWD"] ?? process.cwd();
}
function parseFlag(argv, name) {
  const eq = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i] === `--${name}` ? argv[i + 1] : argv[i].startsWith(eq) ? argv[i].slice(eq.length) : void 0;
    if (v === void 0 && argv[i] !== `--${name}`) continue;
    if (!v || v.startsWith("--")) throw new Error(`--${name} needs a value (--${name} <v> or --${name}=<v>)`);
    return v;
  }
  return void 0;
}
function hasFlag(argv, name) {
  return argv.includes(`--${name}`);
}
function resolveMainRepoRoot(cwd) {
  try {
    const commonDir = (0, import_child_process.execFileSync)("git", ["rev-parse", "--git-common-dir"], {
      cwd,
      encoding: "utf-8"
    }).trim();
    const abs = path18.isAbsolute(commonDir) ? commonDir : path18.resolve(cwd, commonDir);
    const root = path18.dirname(abs);
    if (fs13.existsSync(root)) return root;
  } catch {
  }
  return path18.resolve(cwd);
}
function isLink(p) {
  try {
    return fs13.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}
function sameDir(a, b) {
  try {
    return fs13.realpathSync(a) === fs13.realpathSync(b);
  } catch {
    return path18.resolve(a) === path18.resolve(b);
  }
}
function assertNotLegacyIndexTarget(repoRoot, target, who) {
  if (!indexesAreOffTree(repoRoot)) return;
  const legacy = canonicalizeRealPath(legacyIndexesDir(repoRoot));
  if (isWithin(canonicalizeRealPath(target), legacy)) {
    throw new Error(
      `[${who}] ${target} is inside the legacy .guild/indexes, which is read-only on a layout 2 root; use the cache index dir ${knowledgeIndexesDir(repoRoot)} (omit the flag) after a full learn`
    );
  }
}
function guildPaths(cwd) {
  const repoRoot = resolveMainRepoRoot(cwd);
  const sourceRoot = resolveSourceWorktreeRoot(cwd);
  const guildDir = durableGuildDir(repoRoot);
  const indexesDir = knowledgeIndexesDir(repoRoot);
  const runsDir = path18.join(guildDir, "runs");
  return {
    repoRoot,
    sourceRoot: sameDir(sourceRoot, repoRoot) ? repoRoot : sourceRoot,
    guildDir,
    indexesDir,
    runsDir,
    codebaseMap: path18.join(indexesDir, "codebase-map.json"),
    knowledgeGraph: path18.join(indexesDir, "knowledge-graph.json"),
    knowledgeLinks: path18.join(indexesDir, "knowledge-links.json"),
    knowledgeRecall: path18.join(indexesDir, "knowledge-recall.json"),
    fingerprint: path18.join(indexesDir, "understand-fingerprint.json"),
    partialGraph: path18.join(indexesDir, "understand-partial-graph.json"),
    readPath: (p) => knowledgeIndexReadPath(repoRoot, path18.relative(indexesDir, p))
  };
}
var SCAN_MAX_FILES = 2e4;
function computeLearnSourceBasis(cwd, opts = {}) {
  const probe = probeWorktree(cwd);
  const sourceRoot = probe.root;
  const maxFiles = opts.maxFiles ?? SCAN_MAX_FILES;
  const { files, filter, truncated, unreadable, unsupported } = walkRepo(sourceRoot, maxFiles);
  const subGuilds = [...registeredSubGuildPaths(sourceRoot)].sort();
  const guildignore = readContainedFile(sourceRoot, ".guildignore");
  const ignorePath = path18.join(sourceRoot, ".guildignore");
  const guildignoreRefused = !guildignore && (isLink(ignorePath) || fs13.existsSync(ignorePath));
  const scanPolicy = {
    policy: "guild.learn.scan_policy.v1",
    walker: "walkRepo",
    default_ignore: [...DEFAULT_IGNORE_PATTERNS],
    guildignore: guildignore ? guildignore.toString("utf8") : null,
    sub_guilds_skipped: subGuilds,
    symlinks: "not_followed",
    max_files: maxFiles,
    bytes: "raw"
  };
  const tsconfig = loadTsconfigChain(sourceRoot);
  return computeSourceBasis({
    sourceRoot,
    probe,
    deadline: opts.deadline,
    files,
    inScope: (rel3) => !filter.isIgnored(rel3) && !subGuilds.some((g) => rel3 === g || rel3.startsWith(`${g}/`)),
    scanPolicy,
    resolverPolicy: {
      policy: "guild.learn.resolver_policy.v1",
      resolver: "structural",
      version: 1,
      tsconfig: `extends chain; contained regular files only; depth<=${TSCONFIG_MAX_DEPTH}`
    },
    resolverInputs: ["package.json", ...tsconfig.hops.map((h) => h.path), ...tsconfig.probed],
    resolverUnresolved: [
      ...tsconfig.unresolved,
      ...guildignoreRefused ? [".guildignore: not a contained regular file"] : [],
      // K02: files past the cap are neither inventoried nor compared.
      ...truncated ? [`scan: max_files (${maxFiles}) exceeded; inventory incomplete`] : [],
      ...unreadable.map((d) => `scan: directory ${d || "."} unreadable; inventory incomplete`),
      ...unsupported.map((p) => `scan: ${JSON.stringify(p)} has a backslash or non-UTF-8 bytes in its name; inventory incomplete`)
    ]
  });
}
var LEARN_VERIFY_BUDGET = Object.freeze({ max_files: SCAN_MAX_FILES, max_bytes: 256 * 1024 * 1024, max_ms: 1e4 });
function readJson2(filePath) {
  try {
    return JSON.parse(fs13.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

// scripts/learn/lib/publish.ts
var fs17 = __toESM(require("fs"));
var path22 = __toESM(require("path"));

// src/domains/knowledge/publish/publication.ts
var crypto4 = __toESM(require("node:crypto"));
var fs14 = __toESM(require("node:fs"));
var os2 = __toESM(require("node:os"));
var path19 = __toESM(require("node:path"));
var PUBLICATION_FAULT_STEPS = Object.freeze([
  "lock_acquired",
  "artifact:knowledge-graph.json",
  "artifact:knowledge-recall.json",
  "layers_written",
  "manifest_written",
  "record_written",
  "generation_renamed",
  "successor_claimed",
  "pointer_tmp_written",
  "pointer_renamed",
  "export:knowledge-graph.json",
  "export:knowledge-recall.json",
  "reclaimed"
]);
var ARTIFACT_NAME = /^[a-z0-9][a-z0-9._-]{0,127}\.json$/;
var GEN_DIR = /^[a-f0-9]{64}$/;
var HOST = crypto4.createHash("sha256").update(os2.hostname()).digest("hex").slice(0, 12);
function publicationDir(indexesDir) {
  return path19.join(indexesDir, "publication");
}
function generationsDir(indexesDir) {
  return path19.join(publicationDir(indexesDir), "generations");
}
function sha(bytes) {
  return `sha256:${crypto4.createHash("sha256").update(bytes).digest("hex")}`;
}
function hex(g) {
  return g.slice("sha256:".length);
}
function isGenerationHash(v) {
  return typeof v === "string" && v.startsWith("sha256:") && GEN_DIR.test(v.slice(7));
}
function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
function fsyncPath(p) {
  let fd;
  try {
    fd = fs14.openSync(p, "r");
    fs14.fsyncSync(fd);
  } catch {
  } finally {
    if (fd !== void 0) fs14.closeSync(fd);
  }
}
function writeDurable(p, bytes, mode = 420) {
  const fd = fs14.openSync(p, "wx", mode);
  try {
    fs14.writeSync(fd, typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes);
    fs14.fsyncSync(fd);
  } finally {
    fs14.closeSync(fd);
  }
}
function contained2(indexesDir, target, leafFile = false) {
  const r = checkContained(indexesDir, target, { policy: "physical", requireRegularFileLeaf: leafFile });
  return isRefused(r) ? `${r.code}: ${r.detail}` : null;
}
function ensureDir(indexesDir, dir) {
  const r = prepareContainedWrite(indexesDir, path19.join(dir, ".probe"), { policy: "physical" });
  if (isRefused(r)) throw new PublicationError("containment", `${r.code}: ${r.detail}`);
}
function removeContained(indexesDir, target) {
  if (contained2(indexesDir, path19.dirname(target))) return;
  let st;
  try {
    st = fs14.lstatSync(target);
  } catch {
    return;
  }
  if (st.isSymbolicLink()) fs14.unlinkSync(target);
  else fs14.rmSync(target, { recursive: true, force: true });
}
var PublicationError = class extends Error {
  constructor(code, detail) {
    super(`publication ${code}: ${detail}`);
    this.code = code;
  }
  code;
};
function readOwner(lockDir) {
  try {
    const o = JSON.parse(fs14.readFileSync(path19.join(lockDir, "owner.json"), "utf8"));
    return o && typeof o.pid === "number" && typeof o.token === "string" ? o : null;
  } catch {
    return null;
  }
}
function createOwned(parent, name) {
  const owner = { pid: process.pid, host: HOST, token: crypto4.randomUUID(), acquired_at: (/* @__PURE__ */ new Date()).toISOString() };
  const tmp = path19.join(parent, `.${name}.${owner.token}`);
  fs14.mkdirSync(tmp);
  try {
    writeDurable(path19.join(tmp, "owner.json"), JSON.stringify(owner));
    fs14.renameSync(tmp, path19.join(parent, name));
    return owner;
  } catch (err) {
    const code = err.code;
    if (code === "ENOTEMPTY" || code === "EEXIST" || code === "EPERM" || code === "EISDIR") return null;
    throw err;
  } finally {
    fs14.rmSync(tmp, { recursive: true, force: true });
  }
}
function staleToken(dir) {
  const owner = readOwner(dir);
  return owner && owner.host === HOST && !pidAlive(owner.pid) ? owner.token : null;
}
function removeIfToken(parent, name, token) {
  const dir = path19.join(parent, name);
  const grave = path19.join(parent, `.${name}.dead.${crypto4.randomUUID()}`);
  try {
    fs14.renameSync(dir, grave);
  } catch {
    return false;
  }
  if (readOwner(grave)?.token !== token) {
    try {
      fs14.renameSync(grave, dir);
    } catch {
    }
    return false;
  }
  fs14.rmSync(grave, { recursive: true, force: true });
  return true;
}
function reclaimStaleLock(pubDir) {
  const mutexOwner = createOwned(pubDir, "lock.reclaim");
  if (!mutexOwner) {
    const t = staleToken(path19.join(pubDir, "lock.reclaim"));
    if (t) removeIfToken(pubDir, "lock.reclaim", t);
    return;
  }
  try {
    const t = staleToken(path19.join(pubDir, "lock"));
    if (t) removeIfToken(pubDir, "lock", t);
  } finally {
    removeIfToken(pubDir, "lock.reclaim", mutexOwner.token);
  }
}
function acquirePublisherLock(pubDir, opts = {}) {
  const lockDir = path19.join(pubDir, "lock");
  const deadline = Date.now() + (opts.timeoutMs ?? 3e4);
  fs14.mkdirSync(pubDir, { recursive: true });
  for (let wait = 5; ; wait = Math.min(wait * 2, 100)) {
    let owner;
    try {
      owner = createOwned(pubDir, "lock");
    } catch (err) {
      return { ok: false, detail: String(err) };
    }
    if (owner) {
      const token = owner.token;
      let released = false;
      return {
        ok: true,
        token,
        holds: () => readOwner(lockDir)?.token === token,
        release: () => {
          if (released) return;
          released = true;
          removeIfToken(pubDir, "lock", token);
        }
      };
    }
    if (staleToken(lockDir)) reclaimStaleLock(pubDir);
    if (Date.now() >= deadline) return { ok: false, detail: `publisher lock held: ${JSON.stringify(readOwner(lockDir))}` };
    sleep(wait);
  }
}
function parsePointer(file, indexesDir) {
  const bad = contained2(indexesDir, file, true);
  if (bad) throw new PublicationError("containment", bad);
  const ptr = JSON.parse(fs14.readFileSync(file, "utf8"));
  if (!isGenerationHash(ptr?.generation) || !isGenerationHash(ptr.publication_sha256)) throw new PublicationError("corrupt", "pointer malformed");
  return ptr;
}
function successorFile(indexesDir, parent) {
  return path19.join(publicationDir(indexesDir), "successors", parent ? hex(parent) : "root");
}
function readPointer(indexesDir) {
  const cur = path19.join(publicationDir(indexesDir), "CURRENT");
  let ptr = fs14.existsSync(cur) ? parsePointer(cur, indexesDir) : null;
  if (!ptr) {
    const root = successorFile(indexesDir, null);
    if (!fs14.existsSync(root)) return null;
    ptr = parsePointer(root, indexesDir);
  }
  for (let i = 0; i < 1e5; i++) {
    const next = successorFile(indexesDir, ptr.generation);
    if (!fs14.existsSync(next)) return ptr;
    ptr = parsePointer(next, indexesDir);
  }
  throw new PublicationError("corrupt", "successor chain does not terminate");
}
function readVerified(indexesDir, file, expected) {
  const bad = contained2(indexesDir, file, true);
  if (bad) throw new PublicationError("containment", bad);
  const bytes = fs14.readFileSync(file);
  if (sha(bytes) !== expected) throw new PublicationError("corrupt", `hash mismatch for ${path19.basename(file)}`);
  return bytes;
}
function loadGeneration(indexesDir, generation, publicationSha) {
  const dir = path19.join(generationsDir(indexesDir), hex(generation));
  const recBytes = publicationSha ? readVerified(indexesDir, path19.join(dir, "publication.json"), publicationSha) : fs14.readFileSync(path19.join(dir, "publication.json"));
  const record = JSON.parse(recBytes.toString("utf8"));
  if (record.generation !== generation) throw new PublicationError("corrupt", "record names another generation");
  const manBytes = readVerified(indexesDir, path19.join(dir, "manifest.json"), record.manifest.sha256);
  const manifest = JSON.parse(manBytes.toString("utf8"));
  if (manifest.generation !== generation) throw new PublicationError("corrupt", "manifest names another generation");
  const artifacts = {};
  for (const [name, a] of Object.entries(manifest.artifacts)) {
    if (!ARTIFACT_NAME.test(name)) throw new PublicationError("corrupt", `artifact name ${JSON.stringify(name)}`);
    artifacts[name] = readVerified(indexesDir, path19.join(dir, name), a.sha256);
  }
  if (generationId(manifest) !== generation) throw new PublicationError("corrupt", "generation id does not match its manifest");
  const pointer = {
    schema_version: "guild.knowledge_publication_pointer.v1",
    generation,
    destination_layer_digest: record.destination_layer_digest,
    publication_sha256: sha(recBytes)
  };
  return { pointer, record, manifest, artifacts };
}
function pinFile(indexesDir, generation) {
  try {
    const dir = path19.join(publicationDir(indexesDir), "pins");
    if (contained2(indexesDir, dir)) return null;
    fs14.mkdirSync(dir, { recursive: true });
    const id = `${process.pid}-${crypto4.randomUUID()}`;
    const tmp = path19.join(dir, `.tmp-${id}`);
    writeDurable(tmp, JSON.stringify({ pid: process.pid, host: HOST, generation }));
    const f = path19.join(dir, `${id}.json`);
    fs14.renameSync(tmp, f);
    return f;
  } catch {
    return null;
  }
}
function readPublication(indexesDir, opts = {}) {
  for (let attempt = 0; ; attempt++) {
    const ptr = opts.generation ? null : readPointer(indexesDir);
    const gen = opts.generation ?? ptr?.generation;
    if (!gen) return null;
    const pin = pinFile(indexesDir, gen);
    try {
      const pg = loadGeneration(indexesDir, gen, ptr?.publication_sha256 ?? null);
      if (ptr && pg.pointer.destination_layer_digest !== ptr.destination_layer_digest) {
        throw new PublicationError("corrupt", "pointer layer digest differs from its record");
      }
      return pg;
    } catch (err) {
      if (err.code === "ENOENT" && !opts.generation && attempt < 3) continue;
      if (err.code === "ENOENT" && opts.generation) return null;
      throw err;
    } finally {
      if (pin) fs14.rmSync(pin, { force: true });
    }
  }
}
function exportProvenance(indexesDir, name) {
  const file = path19.join(indexesDir, name);
  let bytes;
  try {
    if (contained2(indexesDir, file, true)) return { provenance: "bypassed", sha256: null };
    bytes = fs14.readFileSync(file);
  } catch {
    return { provenance: "absent", sha256: null };
  }
  const h = sha(bytes);
  const pub = readPublication(indexesDir);
  if (!pub) return { provenance: "unpublished", sha256: h };
  if (pub.manifest.artifacts[name]?.sha256 === h) return { provenance: "current", sha256: h };
  for (const g of safeReaddir(generationsDir(indexesDir))) {
    if (!GEN_DIR.test(g)) continue;
    try {
      const m = JSON.parse(fs14.readFileSync(path19.join(generationsDir(indexesDir), g, "manifest.json"), "utf8"));
      if (m.artifacts?.[name]?.sha256 === h) return { provenance: "lagging", sha256: h };
    } catch {
    }
  }
  return { provenance: "bypassed", sha256: h };
}
function generationId(m) {
  return basisDigest({
    previous_generation: m.previous_generation,
    artifacts: Object.fromEntries(Object.entries(m.artifacts).map(([k, v]) => [k, v.sha256])),
    layers: m.layers,
    source_basis_hash: m.source_basis.source_basis_hash,
    exports: m.exports,
    ...m.decisions ? { decisions: m.decisions } : {}
  });
}
function layerDigest(layers) {
  return basisDigest(
    Object.entries(layers).map(([c, l]) => [c, l.layer_hash]).sort((a, b) => a[0].localeCompare(b[0]))
  );
}
function toBuffers(a) {
  const out = {};
  for (const [k, v] of Object.entries(a)) out[k] = typeof v === "string" ? Buffer.from(v, "utf8") : v;
  return out;
}
function sameBase(base, cur) {
  if (!base || !cur) return !base && !cur;
  return base.generation === cur.generation && base.destination_layer_digest === cur.destination_layer_digest;
}
function validateJob(job) {
  if (!job.channels.length) return "a job declares at least one channel";
  for (const c of job.channels) if (!job.layers[c]) return `channel ${c} has no layer spec`;
  for (const n of [...Object.keys(job.artifacts), ...job.exports ?? []]) if (!ARTIFACT_NAME.test(n)) return `artifact name ${JSON.stringify(n)}`;
  for (const c of job.channels) if (!(job.layers[c].artifact in job.artifacts)) return `channel ${c} artifact ${job.layers[c].artifact} not written`;
  if (basisDigest(job.basis.basis) !== job.basis.source_basis_hash) return "job basis hash is not the digest of its basis";
  return null;
}
function relFromOwner(indexesDir, abs) {
  return path19.join(GUILD_DIR_NAME, "indexes", path19.relative(indexesDir, abs)).split(path19.sep).join("/");
}
function reclaimStaging(indexesDir) {
  const sdir = path19.join(publicationDir(indexesDir), "successors");
  if (!contained2(indexesDir, sdir)) {
    for (const n of safeReaddir(sdir)) {
      const m = /^\.claim-([a-f0-9]{12})-(\d+)-/.exec(n);
      if (m && m[1] === HOST && !pidAlive(Number(m[2]))) removeContained(indexesDir, path19.join(sdir, n));
    }
  }
  const gdir = generationsDir(indexesDir);
  let names = [];
  try {
    names = fs14.readdirSync(gdir);
  } catch {
    return;
  }
  for (const n of names) {
    const m = /^\.(?:stage|reclaim)-([a-f0-9]{12})-(\d+)-/.exec(n);
    if (!m) continue;
    if (m[1] === HOST && !pidAlive(Number(m[2]))) removeContained(indexesDir, path19.join(gdir, n));
  }
}
function livePins(indexesDir) {
  const out = /* @__PURE__ */ new Set();
  const dir = path19.join(publicationDir(indexesDir), "pins");
  if (fs14.existsSync(dir) && contained2(indexesDir, dir)) return null;
  let names = [];
  try {
    names = fs14.readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    const f = path19.join(dir, n);
    const tmp = /^\.tmp-(\d+)-/.exec(n);
    if (tmp) {
      if (!pidAlive(Number(tmp[1]))) removeContained(indexesDir, f);
      continue;
    }
    let pin;
    try {
      pin = JSON.parse(fs14.readFileSync(f, "utf8"));
    } catch {
      return null;
    }
    if (pin.host === HOST && !pidAlive(pin.pid)) {
      removeContained(indexesDir, f);
      continue;
    }
    if (!isGenerationHash(pin.generation)) return null;
    out.add(hex(pin.generation));
  }
  return out;
}
var ORPHAN_GRACE_MS = 10 * 6e4;
function reclaimGenerations(indexesDir, opts = {}) {
  const keep = opts.keep ?? 3;
  const now = opts.now ?? Date.now();
  const removed = [];
  const gdir = generationsDir(indexesDir);
  if (contained2(indexesDir, gdir) || contained2(indexesDir, path19.join(publicationDir(indexesDir), "successors"))) return removed;
  const tip = readPointer(indexesDir);
  if (!tip) return removed;
  advanceCurrent(indexesDir, tip);
  const pins = livePins(indexesDir);
  if (!pins) return removed;
  const chain = [];
  for (let g = tip.generation; g && chain.length < 1e5; ) {
    chain.push(hex(g));
    try {
      g = JSON.parse(fs14.readFileSync(path19.join(gdir, hex(g), "publication.json"), "utf8")).previous_generation;
    } catch {
      g = null;
    }
  }
  const depth = new Map(chain.map((g, i) => [g, i]));
  for (const n of safeReaddir(gdir)) {
    if (!GEN_DIR.test(n) || pins.has(n)) continue;
    const d = depth.get(n);
    if (d !== void 0 && d <= keep) continue;
    if (d === void 0) {
      let age = 0;
      try {
        age = now - fs14.statSync(path19.join(gdir, n)).mtimeMs;
      } catch {
        continue;
      }
      if (age < ORPHAN_GRACE_MS) continue;
    }
    const aside = path19.join(gdir, `.reclaim-${HOST}-${process.pid}-${n}`);
    try {
      fs14.renameSync(path19.join(gdir, n), aside);
    } catch {
      continue;
    }
    const again = livePins(indexesDir);
    if (!again || again.has(n)) {
      try {
        fs14.renameSync(aside, path19.join(gdir, n));
      } catch {
      }
      continue;
    }
    removeContained(indexesDir, aside);
    for (const side of ["hints", "verifications"]) {
      removeContained(indexesDir, path19.join(publicationDir(indexesDir), side, `${n}.jsonl`));
      removeContained(indexesDir, path19.join(publicationDir(indexesDir), side, `${n}.json`));
    }
    removed.push(n);
  }
  reclaimStaging(indexesDir);
  return removed;
}
function advanceCurrent(indexesDir, tip) {
  const pubDir = publicationDir(indexesDir);
  const cur = path19.join(pubDir, "CURRENT");
  if (contained2(indexesDir, cur, true)) return;
  try {
    if (JSON.parse(fs14.readFileSync(cur, "utf8")).generation === tip.generation) return;
  } catch {
  }
  const tmp = path19.join(pubDir, `.CURRENT.${process.pid}.${crypto4.randomUUID()}`);
  writeDurable(tmp, JSON.stringify(tip, null, 2) + "\n");
  fs14.renameSync(tmp, cur);
  fsyncPath(pubDir);
}
function channelOrder(c) {
  return ["structural_graph", "semantic_graph", "recall"].indexOf(c);
}
function publishGeneration(job) {
  const invalid = validateJob(job);
  if (invalid) return { status: "refused", reason: "invalid", detail: invalid };
  const pubDir = publicationDir(job.indexesDir);
  const gdir = generationsDir(job.indexesDir);
  try {
    fs14.mkdirSync(job.indexesDir, { recursive: true });
    ensureDir(job.indexesDir, gdir);
  } catch (err) {
    return { status: "refused", reason: "containment", detail: String(err.message) };
  }
  const fault = job.fault ?? (() => {
  });
  const now = job.now ?? (() => (/* @__PURE__ */ new Date()).toISOString());
  const lock = acquirePublisherLock(pubDir, { timeoutMs: job.lockTimeoutMs });
  if (!lock.ok) return { status: "refused", reason: "lock_timeout", detail: lock.detail };
  let staging = null;
  let inflightPin = null;
  try {
    fault("lock_acquired");
    reclaimStaging(job.indexesDir);
    let base = job.base;
    let rebases = 0;
    for (let round = 0; ; round++) {
      const current = readPublication(job.indexesDir);
      let artifacts = toBuffers(job.artifacts);
      if (!sameBase(base, current?.pointer ?? null)) {
        if (!job.rebase || !current) {
          return {
            status: "refused",
            reason: "destination_moved",
            detail: `built from ${base?.generation ?? "nothing"}, destination is ${current?.pointer.generation ?? "nothing"}`
          };
        }
        artifacts = toBuffers(job.rebase(current));
        rebases++;
      }
      if (job.preserve) {
        const lost = job.preserve(current?.artifacts ?? null, { ...current?.artifacts ?? {}, ...artifacts });
        if (lost) return { status: "refused", reason: "undeclared_layer_change", detail: lost };
      }
      const observed = job.observe();
      const sameShape = (r) => !!r && basisDigest(r.basis) === r.source_basis_hash;
      if (!sameShape(observed) || observed.basis.source_worktree_id !== job.basis.basis.source_worktree_id) {
        return { status: "refused", reason: "source_unknown", detail: "observed basis is missing, malformed or from another worktree" };
      }
      if (observed.source_basis_hash !== job.basis.source_basis_hash) {
        return { status: "refused", reason: "source_drift", detail: `source moved from ${job.basis.source_basis_hash} to ${observed.source_basis_hash}` };
      }
      const unresolved = freshnessFor(job.basis, observed) === "unknown";
      const verifiedAt = now();
      let decisions = null;
      try {
        decisions = job.decisions ? job.decisions() : null;
      } catch (err) {
        return { status: "refused", reason: "invalid", detail: `decision refs unreadable: ${err.message}` };
      }
      const all = { ...current?.artifacts ?? {}, ...artifacts };
      const declared = new Set(job.channels);
      const layers = {};
      const carriedReason = {};
      const channelSet = /* @__PURE__ */ new Set([
        ...job.channels,
        ...Object.keys(current?.manifest.layers ?? {}),
        ...Object.keys(job.layers)
      ]);
      for (const c of [...channelSet].sort((a, b) => channelOrder(a) - channelOrder(b))) {
        const spec = job.layers[c];
        const prev = current?.manifest.layers[c];
        if (!spec) {
          if (prev) {
            layers[c] = prev;
            if (prev.unknown_reason) carriedReason[c] = prev.unknown_reason;
          }
          continue;
        }
        if (!(spec.artifact in all)) continue;
        const layer_hash = spec.digest(all);
        if (declared.has(c)) {
          const how = job.provenance?.[c] ?? "rebuilt";
          if (how === "rebuilt") {
            layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: job.basis.source_basis_hash };
          } else if (how === "derived" && prev) {
            layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: prev.basis_hash, ...prev.unknown_reason ? { unknown_reason: prev.unknown_reason } : {} };
            if (prev.unknown_reason) carriedReason[c] = prev.unknown_reason;
          } else {
            const why = how === "derived" ? "derived from a layer that was never built from source" : job.provenanceReason?.[c] ?? "ingested layer; the basis it was built for is not recorded";
            layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: job.basis.source_basis_hash, unknown_reason: why };
            carriedReason[c] = why;
          }
        } else if (prev) {
          const why = prev.layer_hash !== layer_hash ? "layer changed by a writer that did not rebuild it from source" : prev.unknown_reason;
          layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: prev.basis_hash, ...why ? { unknown_reason: why } : {} };
          if (why) carriedReason[c] = why;
        } else {
          const why = "layer was never published by a writer that builds it";
          layers[c] = { artifact: spec.artifact, layer_hash, basis_hash: job.basis.source_basis_hash, unknown_reason: why };
          carriedReason[c] = why;
        }
      }
      const exportsList = [...new Set(job.exports ?? [])].filter((n) => n in all).sort();
      const manifestBase = {
        previous_generation: current?.pointer.generation ?? null,
        artifacts: Object.fromEntries(
          Object.entries(all).filter((e) => e[1] !== void 0).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k, { sha256: sha(v), bytes: v.length }])
        ),
        layers,
        source_basis: { basis: job.basis.basis, source_basis_hash: job.basis.source_basis_hash, inventory: [...job.basis.inventory ?? []] },
        exports: exportsList,
        ...decisions ? { decisions } : {}
      };
      const generation = generationId(manifestBase);
      const finalDir = path19.join(gdir, hex(generation));
      const reused = fs14.existsSync(finalDir);
      inflightPin = pinFile(job.indexesDir, generation);
      if (!inflightPin) return { status: "refused", reason: "containment", detail: "cannot pin the in-flight generation" };
      if (!reused) {
        staging = path19.join(gdir, `.stage-${HOST}-${process.pid}-${crypto4.randomUUID()}`);
        fs14.mkdirSync(staging);
        for (const [name, bytes] of Object.entries(all)) {
          if (!bytes) continue;
          writeDurable(path19.join(staging, name), bytes, 292);
          fault(`artifact:${name}`);
        }
        fault("layers_written");
        const manifest = { schema_version: "guild.knowledge_publication_manifest.v1", generation, ...manifestBase };
        const manBytes = JSON.stringify(manifest, null, 2) + "\n";
        writeDurable(path19.join(staging, "manifest.json"), manBytes, 292);
        fault("manifest_written");
        const evidence = (p, s, schema) => ({
          source_id: job.identity.source_id,
          path: relFromOwner(job.indexesDir, p),
          sha256: s,
          schema_version: schema,
          observed_at: verifiedAt,
          availability: "available",
          reason: null
        });
        const channels = Object.entries(layers).map(([c, l]) => {
          const current4basis = l.basis_hash === job.basis.source_basis_hash;
          const state = carriedReason[c] || unresolved ? "unknown" : current4basis ? "current_for_basis" : "stale";
          return {
            channel: c,
            state,
            basis_hash: l.basis_hash,
            layer_hash: l.layer_hash,
            output: evidence(path19.join(finalDir, l.artifact), manifestBase.artifacts[l.artifact].sha256, "guild.knowledge_layer_artifact.v1"),
            reason: carriedReason[c] ?? (unresolved ? "resolver inputs outside the basis are unresolved" : current4basis ? null : "layer was built for an older source basis")
          };
        });
        const record = {
          schema_version: "guild.stack.knowledge-publication.v1",
          source_id: job.identity.source_id,
          source_worktree_id: job.basis.basis.source_worktree_id,
          durable_owner_source_id: job.identity.durable_owner_source_id,
          publication_scope_source_id: job.identity.publication_scope_source_id,
          basis: job.basis.basis,
          source_basis_hash: job.basis.source_basis_hash,
          basis_verified_at: unresolved ? null : verifiedAt,
          generation,
          previous_generation: manifestBase.previous_generation,
          destination_layer_digest: layerDigest(layers),
          manifest: evidence(path19.join(finalDir, "manifest.json"), sha(manBytes), manifest.schema_version),
          channels: decisions ? [
            ...channels,
            {
              channel: "project_memory",
              state: decisions.project_memory.state,
              basis_hash: job.basis.source_basis_hash,
              layer_hash: decisions.project_memory.digest,
              output: null,
              reason: decisions.project_memory.reason
            }
          ] : channels,
          decision_refs: decisions?.decision_refs ?? [],
          replan_required: decisions?.replan_required ?? []
        };
        writeDurable(path19.join(staging, "publication.json"), JSON.stringify(record, null, 2) + "\n", 292);
        fault("record_written");
        fsyncPath(staging);
        fs14.renameSync(staging, finalDir);
        staging = null;
        fsyncPath(gdir);
        fault("generation_renamed");
      }
      const loaded = loadGeneration(job.indexesDir, generation, null);
      const pointer = loaded.pointer;
      ensureDir(job.indexesDir, path19.join(pubDir, "successors"));
      const claim = successorFile(job.indexesDir, current?.pointer.generation ?? null);
      const badClaim = contained2(job.indexesDir, claim, true);
      if (badClaim) return { status: "refused", reason: "containment", detail: badClaim };
      const claimTmp = path19.join(path19.dirname(claim), `.claim-${HOST}-${process.pid}-${crypto4.randomUUID()}`);
      writeDurable(claimTmp, JSON.stringify(pointer, null, 2) + "\n");
      fault("successor_tmp");
      try {
        fs14.linkSync(claimTmp, claim);
      } catch (err) {
        fs14.rmSync(claimTmp, { force: true });
        if (err.code !== "EEXIST") throw err;
        base = current?.pointer ?? null;
        if (inflightPin) fs14.rmSync(inflightPin, { force: true });
        inflightPin = null;
        if (!job.rebase || round >= 3) {
          return { status: "refused", reason: "destination_moved", detail: `successor of ${current?.pointer.generation ?? "root"} already claimed` };
        }
        continue;
      }
      fs14.rmSync(claimTmp, { force: true });
      fsyncPath(path19.dirname(claim));
      fault("successor_claimed");
      const tmp = path19.join(pubDir, `.CURRENT.${process.pid}.${crypto4.randomUUID()}`);
      writeDurable(tmp, JSON.stringify(pointer, null, 2) + "\n");
      fault("pointer_tmp_written");
      const curFile = path19.join(pubDir, "CURRENT");
      const badPtr = contained2(job.indexesDir, curFile, true);
      if (!badPtr) {
        fs14.renameSync(tmp, curFile);
        fsyncPath(pubDir);
      }
      fault("pointer_renamed");
      exportLegacy(job.indexesDir, loaded, fault);
      reclaimGenerations(job.indexesDir, { keep: job.keep });
      fault("reclaimed");
      return { status: "published", generation, rebases, reused };
    }
  } finally {
    if (inflightPin) fs14.rmSync(inflightPin, { force: true });
    if (staging) fs14.rmSync(staging, { recursive: true, force: true });
    for (const n of safeReaddir(pubDir)) {
      if (n.startsWith(`.CURRENT.${process.pid}.`)) fs14.rmSync(path19.join(pubDir, n), { force: true });
    }
    lock.release();
  }
}
function safeReaddir(d) {
  try {
    return fs14.readdirSync(d);
  } catch {
    return [];
  }
}
function exportLegacy(indexesDir, gen, fault) {
  for (const name of gen.manifest.exports) {
    const bytes = gen.artifacts[name];
    if (!bytes) continue;
    const target = path19.join(indexesDir, name);
    const bad = contained2(indexesDir, target, true);
    if (bad) throw new PublicationError("containment", bad);
    try {
      if (sha(fs14.readFileSync(target)) === gen.manifest.artifacts[name].sha256) {
        fault(`export:${name}`);
        continue;
      }
    } catch {
    }
    const tmp = path19.join(indexesDir, `.${name}.${process.pid}.${crypto4.randomUUID()}.tmp`);
    writeDurable(tmp, bytes);
    fs14.renameSync(tmp, target);
    fault(`export:${name}`);
  }
}

// src/domains/knowledge/write/decision-propagation.ts
var crypto5 = __toESM(require("node:crypto"));
var fs15 = __toESM(require("node:fs"));
var path20 = __toESM(require("node:path"));
var DECISION_EVENT_SCHEMA = "guild.decision_event.v1";
var DECISION_PIN_SCHEMA = "guild.decision_pin.v1";
var DECISION_PROPAGATION_SCHEMA = "guild.decision_propagation.v1";
var ENTITY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var EVENT_FILE = /^(\d{12})\.json$/;
var SHA = /^sha256:[a-f0-9]{64}$/;
var C13_ENTITY_CAP = 100;
var DecisionLedgerError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "DecisionLedgerError";
  }
};
function absent(code) {
  return code === "root-unresolvable" || code === "no-existing-ancestor";
}
function sha2(bytes) {
  return `sha256:${crypto5.createHash("sha256").update(bytes).digest("hex")}`;
}
function decisionsHome(guildDir) {
  return path20.join(guildDir, "knowledge", "decisions");
}
function ownerSourceId(guildDir) {
  return sourceWorktreeId(path20.dirname(path20.resolve(guildDir)));
}
function readInside(root, abs) {
  const c = checkContained(root, abs, { policy: "physical", requireRegularFileLeaf: true });
  if (isRefused(c)) {
    if (absent(c.code)) return null;
    throw new DecisionLedgerError(`${abs}: ${c.code}`);
  }
  try {
    return fs15.readFileSync(c.realPath);
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}
function isEntity(v, kind) {
  const e = v;
  return !!e && typeof e === "object" && typeof e.source_id === "string" && ENTITY_ID.test(e.source_id) && typeof e.id === "string" && ENTITY_ID.test(e.id) && typeof e.revision === "string" && SHA.test(e.revision) && (kind === void 0 || e.kind === kind);
}
function parseEvent(bytes, seq, prev) {
  let ev;
  try {
    ev = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new DecisionLedgerError(`event ${seq} is not JSON`);
  }
  if (ev.schema_version !== DECISION_EVENT_SCHEMA || ev.event !== "accepted") throw new DecisionLedgerError(`event ${seq} has an unknown schema or kind`);
  if (ev.seq !== seq) throw new DecisionLedgerError(`event ${seq} names seq ${String(ev.seq)}`);
  if (ev.prev_event_sha256 !== prev) throw new DecisionLedgerError(`event ${seq} does not chain to its predecessor`);
  if (!isEntity(ev.decision, "decision")) throw new DecisionLedgerError(`event ${seq} has an invalid decision ref`);
  if (!Array.isArray(ev.supersedes) || !ev.supersedes.every((s) => isEntity(s, "decision"))) throw new DecisionLedgerError(`event ${seq} has an invalid supersedes list`);
  if (typeof ev.page !== "string" || !Array.isArray(ev.supersedes_unrecorded) || !ev.supersedes_unrecorded.every((x) => typeof x === "string")) throw new DecisionLedgerError(`event ${seq} is incomplete`);
  const fc = ev.from_candidate;
  if (fc != null && (typeof fc.path !== "string" || typeof fc.revision !== "string" || !SHA.test(fc.revision))) throw new DecisionLedgerError(`event ${seq} has an invalid candidate ref`);
  return ev;
}
function readDecisionLedger(guildDir, allowMissingCheckpoint = false) {
  const dir = path20.join(decisionsHome(guildDir), "events");
  const c = checkContained(guildDir, dir, { policy: "physical" });
  const ledger = { head: null, events: [], decisions: /* @__PURE__ */ new Map(), tombstones: /* @__PURE__ */ new Map() };
  if (isRefused(c) && !absent(c.code)) throw new DecisionLedgerError(`events dir: ${c.code}`);
  const eventsDir = isRefused(c) ? null : c.realPath;
  const seqs = (eventsDir && fs15.existsSync(eventsDir) ? fs15.readdirSync(eventsDir) : []).map((n) => EVENT_FILE.exec(n)).filter((m) => m !== null).map((m) => Number(m[1])).sort((a, b) => a - b);
  let prev = null;
  const chainShas = [];
  for (let i = 0; i < seqs.length; i++) {
    if (seqs[i] !== i + 1) throw new DecisionLedgerError(`event sequence has a gap at ${i + 1}`);
    const bytes = readInside(guildDir, path20.join(eventsDir, eventName(i + 1)));
    if (!bytes) throw new DecisionLedgerError(`event ${i + 1} vanished`);
    const ev = parseEvent(bytes, i + 1, prev);
    prev = sha2(bytes);
    chainShas.push(prev);
    ledger.events.push(ev);
    apply(ledger, ev);
  }
  if (prev) ledger.head = { seq: seqs.length, sha256: prev };
  const ckBytes = readInside(guildDir, path20.join(decisionsHome(guildDir), "head.json"));
  if (ckBytes) {
    let ck;
    try {
      ck = JSON.parse(ckBytes.toString("utf8"));
    } catch {
      throw new DecisionLedgerError("head checkpoint is not JSON");
    }
    if (typeof ck.seq !== "number" || typeof ck.sha256 !== "string") throw new DecisionLedgerError("head checkpoint is invalid");
    if (ck.seq > seqs.length) throw new DecisionLedgerError(`ledger truncated: checkpoint names seq ${ck.seq}, chain ends at ${seqs.length}`);
    if (ck.seq > 0 && chainShas[ck.seq - 1] !== ck.sha256) throw new DecisionLedgerError(`ledger forked: event ${ck.seq} does not match the checkpoint`);
  } else if (seqs.length > 0 && !allowMissingCheckpoint) {
    throw new DecisionLedgerError("events exist without a head checkpoint");
  }
  return ledger;
}
function apply(ledger, ev) {
  const decisions = ledger.decisions;
  const prior = decisions.get(ev.decision.id);
  if (prior?.status === "superseded" || ledger.tombstones.has(ev.decision.id)) throw new DecisionLedgerError(`event ${ev.seq} re-accepts superseded ${ev.decision.id}`);
  decisions.set(ev.decision.id, {
    ref: ev.decision,
    page: ev.page,
    status: "accepted",
    superseded_by: null,
    revisions: [...prior?.revisions ?? [], ev.decision.revision]
  });
  for (const s of ev.supersedes) {
    const st = decisions.get(s.id);
    if (!st || st.status !== "accepted" || st.ref.revision !== s.revision) {
      throw new DecisionLedgerError(`event ${ev.seq} supersedes ${s.id} at a revision that was not authority`);
    }
    st.status = "superseded";
    st.superseded_by = ev.decision;
  }
  for (const id of ev.supersedes_unrecorded) {
    if (!ENTITY_ID.test(id) || decisions.has(id)) throw new DecisionLedgerError(`event ${ev.seq} has an invalid unrecorded supersession ${id}`);
    ledger.tombstones.set(id, ev.decision);
  }
}
function eventName(seq) {
  return `${String(seq).padStart(12, "0")}.json`;
}
var KIND_HOME = {
  plan: { dir: "plan", entity: "knowledge" },
  summary: { dir: path20.join("memory", "summaries"), entity: "memory" },
  lesson: { dir: path20.join("memory", "lessons"), entity: "memory" }
};
function readPins(guildDir) {
  const dir = path20.join(decisionsHome(guildDir), "pins");
  const c = checkContained(guildDir, dir, { policy: "physical" });
  if (isRefused(c)) {
    if (absent(c.code)) return [];
    throw new DecisionLedgerError(`pins dir: ${c.code}`);
  }
  if (!fs15.existsSync(c.realPath)) return [];
  const out = [];
  for (const n of fs15.readdirSync(c.realPath).sort()) {
    if (!/^[a-f0-9]{32}\.json$/.test(n)) continue;
    const bytes = readInside(guildDir, path20.join(c.realPath, n));
    if (!bytes) continue;
    let pin;
    try {
      pin = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new DecisionLedgerError(`pin ${n} is not JSON`);
    }
    if (pin.schema_version !== DECISION_PIN_SCHEMA || !isEntity(pin.dependent) || !(pin.dependent_kind in KIND_HOME) || !Array.isArray(pin.decisions) || !pin.decisions.every((d) => isEntity(d, "decision"))) {
      throw new DecisionLedgerError(`pin ${n} is invalid`);
    }
    if (`${crypto5.createHash("sha256").update(pin.dependent.id).digest("hex").slice(0, 32)}.json` !== n) throw new DecisionLedgerError(`pin ${n} names another dependent`);
    out.push(pin);
  }
  return out;
}
function computeReport(guildDir, now) {
  const ledger = readDecisionLedger(guildDir);
  const pins = readPins(guildDir);
  const pageSha = /* @__PURE__ */ new Map();
  const pageOf = (st) => {
    if (!pageSha.has(st.page)) {
      let b = null;
      try {
        b = readInside(guildDir, path20.join(guildDir, st.page));
      } catch {
        b = null;
      }
      pageSha.set(st.page, b ? sha2(b) : null);
    }
    return pageSha.get(st.page) ?? null;
  };
  const referenced = /* @__PURE__ */ new Map();
  const dependents = [];
  for (const pin of pins) {
    const stale = [];
    for (const d of pin.decisions) {
      const st = ledger.decisions.get(d.id);
      if (!st) {
        throw new DecisionLedgerError(`pin ${pin.dependent.id} names ${d.id}, which the ledger does not hold`);
      }
      if (st.status === "superseded") stale.push({ pinned: d, superseded_by: st.superseded_by, reason: "superseded" });
      else if (st.ref.revision !== d.revision) stale.push({ pinned: d, superseded_by: st.ref, reason: "revised" });
      else {
        const live = pageOf(st);
        if (live === null) stale.push({ pinned: d, superseded_by: null, reason: "page_missing" });
        else if (live !== st.ref.revision) stale.push({ pinned: d, superseded_by: null, reason: "page_changed" });
        else referenced.set(st.ref.id, st.ref);
      }
      const succId = st.status === "superseded" ? st.superseded_by?.id : st.ref.revision !== d.revision ? st.ref.id : void 0;
      const succ = succId ? ledger.decisions.get(succId) : void 0;
      if (succ?.status === "accepted" && pageOf(succ) === succ.ref.revision) referenced.set(succ.ref.id, succ.ref);
    }
    let observed = null;
    try {
      const b = readInside(guildDir, path20.join(guildDir, pin.path));
      observed = b ? sha2(b) : null;
    } catch {
      observed = null;
    }
    const reasons = stale.map((s) => `${s.pinned.id}: ${s.reason}${s.superseded_by ? ` by ${s.superseded_by.id}` : ""}`);
    const drift = observed !== pin.dependent.revision;
    if (drift) reasons.push(observed === null ? "dependent file is missing" : "dependent bytes changed since the pin; the pin was not updated");
    let state;
    if (pin.dependent_kind === "plan") state = stale.length || drift ? "replan_required" : "current";
    else state = stale.length ? "stale" : drift ? "unknown" : "current";
    dependents.push({ dependent: pin.dependent, dependent_kind: pin.dependent_kind, path: pin.path, pinned: pin.decisions, state, observed_revision: observed, stale_decisions: stale, reasons });
  }
  const memory = dependents.filter((d) => d.dependent_kind !== "plan");
  const memStale = memory.filter((d) => d.state === "stale").map((d) => d.dependent);
  const memUnknown = memory.filter((d) => d.state === "unknown").map((d) => d.dependent);
  const byId = (a, b) => a.id.localeCompare(b.id);
  return {
    schema_version: DECISION_PROPAGATION_SCHEMA,
    owner_source_id: ownerSourceId(guildDir),
    ledger_head: ledger.head,
    generated_at: now,
    decision_refs: [...referenced.values()].sort(byId),
    replan_required: dependents.filter((d) => d.state === "replan_required").map((d) => d.dependent).sort(byId),
    project_memory: { state: memUnknown.length ? "unknown" : memStale.length ? "stale" : "current_for_basis", stale: memStale.sort(byId), unknown: memUnknown.sort(byId) },
    dependents: dependents.sort((a, b) => byId(a.dependent, b.dependent))
  };
}
function decisionPublicationRefs(guildDir, now) {
  const home = decisionsHome(guildDir);
  if (!["events", "pins", "head.json"].some((n) => fs15.existsSync(path20.join(home, n)))) return null;
  const r = computeReport(path20.resolve(guildDir), now ?? (/* @__PURE__ */ new Date()).toISOString());
  if (r.decision_refs.length > C13_ENTITY_CAP || r.replan_required.length > C13_ENTITY_CAP) {
    throw new DecisionLedgerError(`decision refs exceed the C13 cap of ${C13_ENTITY_CAP}`);
  }
  const memStateReason = r.project_memory.state === "stale" ? `pinned decisions superseded or changed: ${r.project_memory.stale.map((e) => e.id).join(", ")}`.slice(0, 4096) : r.project_memory.state === "unknown" ? `memory changed since its pin: ${r.project_memory.unknown.map((e) => e.id).join(", ")}`.slice(0, 4096) : null;
  return {
    decision_refs: r.decision_refs,
    replan_required: r.replan_required,
    project_memory: {
      state: r.project_memory.state,
      reason: memStateReason,
      // Every dependent binding (its revision, pinned decisions and state) is in the digest.
      digest: sha2(canonicalJson2(r.dependents.map((d) => [d.dependent, d.state, d.pinned])))
    }
  };
}

// scripts/learn/lib/schema.ts
var fs16 = __toESM(require("fs"));
var path21 = __toESM(require("path"));
var NODE_TYPES = sealSet([
  "file",
  "function",
  "class",
  "module",
  "concept",
  "config",
  "document",
  "service",
  "table",
  "endpoint",
  "pipeline",
  "schema",
  "resource",
  "domain",
  "flow",
  "step",
  "article",
  "entity",
  "topic",
  "claim",
  "source"
], "NODE_TYPES");
var NODE_TYPES_V2 = sealSet([
  ...NODE_TYPES,
  "wiki_page",
  // first-class in v2; v1 aliased this to article — alias removed
  "diagram"
  // new in v2: fenced mermaid blocks, .svg files
], "NODE_TYPES_V2");
var EDGE_TYPES = sealSet([
  // Structural
  "imports",
  "exports",
  "contains",
  "inherits",
  "implements",
  "implemented_by",
  // Behavioral
  "calls",
  "subscribes",
  "publishes",
  "middleware",
  // Data flow
  "reads_from",
  "writes_to",
  "transforms",
  "validates",
  // Dependencies
  "depends_on",
  "tested_by",
  "configures",
  // Semantic
  "related",
  "similar_to",
  // Infrastructure
  "deploys",
  "serves",
  "provisions",
  "triggers",
  // Schema/Data
  "migrates",
  "documents",
  "routes",
  "defines_schema",
  // Domain
  "contains_flow",
  "flow_step",
  "cross_domain",
  // Knowledge
  "cites",
  "contradicts",
  "builds_on",
  "exemplifies",
  "categorized_under",
  "authored_by"
], "EDGE_TYPES");
var EDGE_TYPES_V2 = sealSet([
  ...EDGE_TYPES,
  "subtopic_of",
  // hierarchy; acyclic, tree (single-parent), depth-monotone (SC-2)
  "relates_to",
  // weighted, LLM-judged (SC-3)
  "evidenced_by",
  // knowledge→artifact, cross-modal (SC-4)
  "belongs_to_domain",
  // topic→domain membership (SC-5)
  "mentions",
  // modality bridge (SC-3)
  "defines"
  // modality bridge (first-class v2 — NOT aliased to defines_schema)
  // NOTE: "related" is already in v1 EDGE_TYPES (wikilink edges use it)
], "EDGE_TYPES_V2");
var NODE_CATEGORIES = sealSet([
  // Code structure
  "function",
  "class",
  "module",
  "config",
  "endpoint",
  "pipeline",
  "schema",
  // Knowledge
  "concept",
  "fact",
  "claim",
  "principle",
  "definition",
  "example",
  // Documentation
  "guide",
  "tutorial",
  "reference",
  "overview",
  "changelog",
  "architecture",
  // Organizational
  "decision",
  "standard",
  "recipe",
  "checklist",
  // Content
  "component",
  "domain",
  "diagram",
  "index",
  "note"
], "NODE_CATEGORIES");
var KNOWLEDGE_CONFIG_DEFAULTS = {
  maxDepth: 8,
  // hard ceiling on subtopic_of tree depth
  maxBranching: 12,
  // per-node subtopic_of fan-out limit
  minTopicImportance: 0.4,
  // numeric importance_score threshold; below → fold into parent
  relMinConf: 0.5,
  // min confidence for LLM-judged relates_to/evidenced_by edges
  maxFiles: 3e3,
  // cost gate: max files per K-stage run
  maxTokens: 1e6,
  // cost gate: max LLM output tokens per run
  batchSize: 20
  // files per LLM batch
};
var DIRECTIONS = sealSet(["out", "in", "bi"], "DIRECTIONS");
var CONFIDENCE = sealSet(["high", "medium", "low"], "CONFIDENCE");
var NODE_TYPE_ALIASES = {
  func: "function",
  fn: "function",
  method: "function",
  interface: "class",
  struct: "class",
  mod: "module",
  pkg: "module",
  package: "module",
  container: "service",
  deployment: "service",
  pod: "service",
  doc: "document",
  readme: "document",
  docs: "document",
  job: "pipeline",
  ci: "pipeline",
  route: "endpoint",
  api: "endpoint",
  query: "endpoint",
  mutation: "endpoint",
  setting: "config",
  env: "config",
  configuration: "config",
  infra: "resource",
  infrastructure: "resource",
  terraform: "resource",
  migration: "table",
  database: "table",
  db: "table",
  view: "table",
  proto: "schema",
  protobuf: "schema",
  definition: "schema",
  typedef: "schema",
  business_domain: "domain",
  business_flow: "flow",
  business_process: "flow",
  task: "step",
  business_step: "step",
  note: "article",
  page: "article",
  // v1 alias: wiki_page → article (v1 read path ONLY; v2 makes wiki_page first-class)
  wiki_page: "article",
  person: "entity",
  actor: "entity",
  organization: "entity",
  tag: "topic",
  category: "topic",
  theme: "topic",
  assertion: "claim",
  decision: "claim",
  thesis: "claim",
  reference: "source",
  raw: "source",
  paper: "source"
};
var EDGE_TYPE_ALIASES = {
  extends: "inherits",
  invokes: "calls",
  invoke: "calls",
  uses: "depends_on",
  requires: "depends_on",
  relates_to: "related",
  related_to: "related",
  similar: "similar_to",
  import: "imports",
  export: "exports",
  contain: "contains",
  publish: "publishes",
  subscribe: "subscribes",
  describes: "documents",
  documented_by: "documents",
  creates: "provisions",
  exposes: "serves",
  listens: "serves",
  deploys_to: "deploys",
  migrates_to: "migrates",
  routes_to: "routes",
  triggers_on: "triggers",
  fires: "triggers",
  defines: "defines_schema",
  has_flow: "contains_flow",
  next_step: "flow_step",
  interacts_with: "cross_domain",
  references: "cites",
  cites_source: "cites",
  conflicts_with: "contradicts",
  disagrees_with: "contradicts",
  refines: "builds_on",
  elaborates: "builds_on",
  illustrates: "exemplifies",
  instance_of: "exemplifies",
  example_of: "exemplifies",
  belongs_to: "categorized_under",
  tagged_with: "categorized_under",
  written_by: "authored_by",
  created_by: "authored_by"
  // NOTE (LOCKED invariant): "implemented_by" is intentionally NOT aliased —
  // aliasing it to "implements" would invert edge direction.
};
var DIRECTION_ALIASES = {
  // Frozen Guild direction enum is out|in|bi (NOT UA's forward/backward/...).
  forward: "out",
  outbound: "out",
  to: "out",
  out_: "out",
  backward: "in",
  inbound: "in",
  from: "in",
  bidirectional: "bi",
  both: "bi",
  mutual: "bi",
  "bi-directional": "bi"
};
function sanitize(d) {
  const r = { ...d };
  if (d.tour == null) r.tour = [];
  if (d.layers == null) r.layers = [];
  if (d.edges == null) r.edges = [];
  if (Array.isArray(d.nodes)) {
    r.nodes = d.nodes.map((n) => {
      if (typeof n !== "object" || n === null) return n;
      const x = { ...n };
      if (x.source_refs === null) delete x.source_refs;
      if (x.confidence === null) delete x.confidence;
      if (typeof x.type === "string") x.type = x.type.toLowerCase();
      return x;
    });
  }
  if (Array.isArray(d.edges)) {
    r.edges = d.edges.map((e) => {
      if (typeof e !== "object" || e === null) return e;
      const x = { ...e };
      if (x.description === null) delete x.description;
      if (typeof x.type === "string") x.type = x.type.toLowerCase();
      if (typeof x.direction === "string") x.direction = x.direction.toLowerCase();
      return x;
    });
  }
  return r;
}
function normalize(d) {
  const r = { ...d };
  if (Array.isArray(d.nodes)) {
    r.nodes = d.nodes.map(
      (n) => n && typeof n.type === "string" && n.type in NODE_TYPE_ALIASES ? { ...n, type: NODE_TYPE_ALIASES[n.type] } : n
    );
  }
  if (Array.isArray(d.edges)) {
    r.edges = d.edges.map((e) => {
      if (!e || typeof e !== "object") return e;
      let x = e;
      if (typeof e.type === "string" && e.type in EDGE_TYPE_ALIASES) {
        x = { ...x, type: EDGE_TYPE_ALIASES[e.type] };
      }
      if (typeof x.direction === "string" && x.direction in DIRECTION_ALIASES) {
        x = { ...x, direction: DIRECTION_ALIASES[x.direction] };
      }
      return x;
    });
  }
  return r;
}
function autoFix(d) {
  const issues = [];
  const r = { ...d };
  if (Array.isArray(d.nodes)) {
    r.nodes = d.nodes.map((n, i) => {
      if (typeof n !== "object" || n === null) return n;
      const x = { ...n };
      const label = x.name || x.id || `index ${i}`;
      if (!x.type || typeof x.type !== "string") {
        x.type = "file";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}] ("${label}"): type defaulted to "file"` });
      }
      if (!Array.isArray(x.source_refs)) {
        x.source_refs = [];
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}] ("${label}"): source_refs defaulted to []` });
      }
      if (typeof x.confidence !== "string" || !CONFIDENCE.has(x.confidence)) {
        x.confidence = "low";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}] ("${label}"): confidence defaulted to "low"` });
      }
      if (typeof x.name !== "string" || x.name === "") {
        x.name = x.id || `node-${i}`;
        issues.push({ level: "auto-corrected", category: "missing-field", message: `nodes[${i}]: name defaulted to id` });
      }
      return x;
    });
  }
  if (Array.isArray(d.edges)) {
    r.edges = d.edges.map((e, i) => {
      if (typeof e !== "object" || e === null) return e;
      const x = { ...e };
      if (!x.type || typeof x.type !== "string") {
        x.type = "depends_on";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `edges[${i}]: type defaulted to "depends_on"` });
      }
      if (typeof x.direction !== "string" || !DIRECTIONS.has(x.direction)) {
        x.direction = "out";
        issues.push({ level: "auto-corrected", category: "missing-field", message: `edges[${i}]: direction defaulted to "out"` });
      }
      if (x.weight === void 0 || x.weight === null) {
        x.weight = 0.5;
        issues.push({ level: "auto-corrected", category: "missing-field", message: `edges[${i}]: weight defaulted to 0.5` });
      } else if (typeof x.weight === "string") {
        const p = parseFloat(x.weight);
        x.weight = isNaN(p) ? 0.5 : p;
        issues.push({ level: "auto-corrected", category: "type-coercion", message: `edges[${i}]: weight coerced from string` });
      }
      if (typeof x.weight === "number" && (x.weight < 0 || x.weight > 1)) {
        const o = x.weight;
        x.weight = Math.max(0, Math.min(1, x.weight));
        issues.push({ level: "auto-corrected", category: "out-of-range", message: `edges[${i}]: weight ${o} clamped to ${x.weight}` });
      }
      return x;
    });
  }
  return { data: r, issues };
}
function validateGraph(input) {
  if (typeof input !== "object" || input === null) {
    return { success: false, issues: [], fatal: "Invalid input: not an object" };
  }
  const sanitized = sanitize(input);
  const normalized = normalize(sanitized);
  const { data: fixed, issues } = autoFix(normalized);
  for (const c of ["nodes", "edges", "layers", "tour"]) {
    if (c in fixed && fixed[c] !== void 0 && !Array.isArray(fixed[c])) {
      return { success: false, issues, fatal: `"${c}" must be an array when present` };
    }
  }
  const project = fixed.project;
  if (!project || typeof project !== "object" || typeof project.name !== "string") {
    return { success: false, issues, fatal: "Missing or invalid project metadata" };
  }
  const validNodes = [];
  for (let i = 0; i < (fixed.nodes ?? []).length; i++) {
    const n = fixed.nodes[i];
    if (n && typeof n.id === "string" && typeof n.type === "string" && NODE_TYPES.has(n.type) && typeof n.name === "string") {
      validNodes.push(n);
    } else {
      issues.push({ level: "dropped", category: "invalid-node", message: `nodes[${i}]: invalid (id/type/name) \u2014 removed` });
    }
  }
  if (validNodes.length === 0) {
    return { success: false, issues, fatal: "No valid nodes found in knowledge graph" };
  }
  const ids = new Set(validNodes.map((n) => n.id));
  const validEdges = [];
  for (let i = 0; i < (fixed.edges ?? []).length; i++) {
    const e = fixed.edges[i];
    if (!e || typeof e.source !== "string" || typeof e.target !== "string") {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edges[${i}]: missing source/target \u2014 removed` });
      continue;
    }
    if (typeof e.type !== "string" || !EDGE_TYPES.has(e.type)) {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edges[${i}]: unknown type "${e.type}" \u2014 removed` });
      continue;
    }
    if (!ids.has(e.source)) {
      issues.push({ level: "dropped", category: "invalid-reference", message: `edges[${i}]: source "${e.source}" not in nodes \u2014 removed` });
      continue;
    }
    if (!ids.has(e.target)) {
      issues.push({ level: "dropped", category: "invalid-reference", message: `edges[${i}]: target "${e.target}" not in nodes \u2014 removed` });
      continue;
    }
    validEdges.push(e);
  }
  const validLayers = [];
  for (let i = 0; i < (fixed.layers ?? []).length; i++) {
    const l = fixed.layers[i];
    if (l && typeof l.id === "string" && typeof l.name === "string" && Array.isArray(l.nodeIds)) {
      validLayers.push({
        id: l.id,
        name: l.name,
        description: typeof l.description === "string" ? l.description : "",
        nodeIds: l.nodeIds.filter((x) => ids.has(x))
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-layer", message: `layers[${i}]: invalid \u2014 removed` });
    }
  }
  const validTour = [];
  for (let i = 0; i < (fixed.tour ?? []).length; i++) {
    const t = fixed.tour[i];
    if (t && typeof t.title === "string" && Array.isArray(t.nodeIds)) {
      validTour.push({
        order: typeof t.order === "number" ? t.order : i,
        title: t.title,
        description: typeof t.description === "string" ? t.description : "",
        nodeIds: t.nodeIds.filter((x) => ids.has(x)),
        ...typeof t.languageLesson === "string" ? { languageLesson: t.languageLesson } : {}
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-tour-step", message: `tour[${i}]: invalid \u2014 removed` });
    }
  }
  const graph = {
    version: typeof fixed.version === "string" ? fixed.version : "guild.knowledge_graph.v1",
    ...fixed.kind === "knowledge" || fixed.kind === "codebase" ? { kind: fixed.kind } : { kind: "codebase" },
    generated_from_commit: typeof fixed.generated_from_commit === "string" ? fixed.generated_from_commit : "unknown",
    project: {
      name: project.name,
      description: typeof project.description === "string" ? project.description : ""
    },
    nodes: validNodes,
    edges: validEdges,
    layers: validLayers,
    tour: validTour
  };
  return { success: true, data: graph, issues };
}
var KNOWLEDGE_NODE_TYPES_V2 = /* @__PURE__ */ new Set([
  "topic",
  "concept",
  "claim",
  "entity",
  "wiki_page",
  "diagram"
]);
function anchorToPath(anchor) {
  const hashIdx = anchor.indexOf("#");
  return hashIdx === -1 ? anchor : anchor.slice(0, hashIdx);
}
function anchorFragment(anchor) {
  const hashIdx = anchor.indexOf("#");
  return hashIdx === -1 ? void 0 : anchor.slice(hashIdx + 1);
}
function resolveAnchor(repoRoot, anchor) {
  if (!anchor || typeof anchor !== "string") return false;
  const relPath = anchorToPath(anchor);
  if (!relPath) return false;
  const absPath = path21.resolve(repoRoot, relPath);
  try {
    if (!fs16.existsSync(absPath)) return false;
  } catch {
    return false;
  }
  const fragment = anchorFragment(anchor);
  if (!fragment) {
    return true;
  }
  let content;
  try {
    content = fs16.readFileSync(absPath, "utf8");
  } catch {
    return false;
  }
  if (fragment === "svg") {
    if (!relPath.toLowerCase().endsWith(".svg")) return false;
    return /<svg[\s>]/i.test(content);
  }
  if (relPath.toLowerCase().endsWith(".svg")) {
    const idPattern = new RegExp(`\\bid=["']${fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`);
    return idPattern.test(content);
  }
  const lineRangeMatch = fragment.match(/^L(\d+)-L(\d+)$/);
  if (lineRangeMatch) {
    const start = parseInt(lineRangeMatch[1], 10);
    const end = parseInt(lineRangeMatch[2], 10);
    const lines = content.split("\n");
    const lineCount = lines.length;
    return start >= 1 && end >= start && end <= lineCount;
  }
  const mermaidMatch = fragment.match(/^mermaid-(\d+)$/);
  if (mermaidMatch) {
    const idx = parseInt(mermaidMatch[1], 10);
    let count = 0;
    const mermaidFenceRe = /^```mermaid\b/m;
    let searchStart = 0;
    while (true) {
      const found = content.indexOf("```mermaid", searchStart);
      if (found === -1) break;
      if (count === idx) return true;
      count++;
      searchStart = found + 1;
    }
    return false;
  }
  const headingRe = /^#{1,6}\s+(.+)$/gm;
  let match;
  while ((match = headingRe.exec(content)) !== null) {
    const raw = match[1].trim();
    const slug = raw.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    if (slug === fragment) return true;
  }
  return false;
}
function validateSubtopicGraph(edges, nodeIds, maxDepth, maxBranching) {
  const childToParents = /* @__PURE__ */ new Map();
  const parentToChildren = /* @__PURE__ */ new Map();
  for (const e of edges) {
    if (e.type !== "subtopic_of") continue;
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) continue;
    if (!childToParents.has(e.source)) childToParents.set(e.source, /* @__PURE__ */ new Set());
    childToParents.get(e.source).add(e.target);
    if (!parentToChildren.has(e.target)) parentToChildren.set(e.target, /* @__PURE__ */ new Set());
    parentToChildren.get(e.target).add(e.source);
  }
  for (const [child, parents] of childToParents.entries()) {
    if (parents.size > 1) {
      return `subtopic_of multi-parent violation: node "${child}" has ${parents.size} parents [${[...parents].sort().join(", ")}] \u2014 tree contract requires exactly one parent (SC-2)`;
    }
  }
  const childToParent = /* @__PURE__ */ new Map();
  for (const [child, parents] of childToParents.entries()) {
    childToParent.set(child, [...parents][0]);
  }
  for (const [parentId, children] of parentToChildren.entries()) {
    if (children.size > maxBranching) {
      return `subtopic_of fan-out violation: node "${parentId}" has ${children.size} children, exceeding maxBranching ${maxBranching} (SC-2)`;
    }
  }
  const visited = /* @__PURE__ */ new Set();
  const inStack = /* @__PURE__ */ new Set();
  function hasCycle(nodeId) {
    if (inStack.has(nodeId)) return true;
    if (visited.has(nodeId)) return false;
    inStack.add(nodeId);
    const parent = childToParent.get(nodeId);
    if (parent && nodeIds.has(parent)) {
      if (hasCycle(parent)) return true;
    }
    inStack.delete(nodeId);
    visited.add(nodeId);
    return false;
  }
  for (const id of nodeIds) {
    if (!visited.has(id)) {
      if (hasCycle(id)) {
        return `subtopic_of cycle detected \u2014 v2 invariant violation (SC-2)`;
      }
    }
  }
  const depths = /* @__PURE__ */ new Map();
  function getDepth(nodeId, callStack) {
    if (depths.has(nodeId)) return depths.get(nodeId);
    if (callStack.has(nodeId)) return 0;
    const parent = childToParent.get(nodeId);
    if (!parent || !nodeIds.has(parent)) {
      depths.set(nodeId, 0);
      return 0;
    }
    callStack.add(nodeId);
    const d = getDepth(parent, callStack) + 1;
    callStack.delete(nodeId);
    depths.set(nodeId, d);
    return d;
  }
  for (const id of nodeIds) {
    const d = getDepth(id, /* @__PURE__ */ new Set());
    if (d > maxDepth) {
      return `subtopic_of depth ${d} exceeds maxDepth ${maxDepth} at node "${id}" \u2014 SC-2 violation`;
    }
  }
  return null;
}
function canonicalSortNodes(nodes) {
  return [...nodes].sort((a, b) => {
    const aid = typeof a.id === "string" ? a.id : "";
    const bid = typeof b.id === "string" ? b.id : "";
    return aid < bid ? -1 : aid > bid ? 1 : 0;
  });
}
function canonicalSortEdges(edges) {
  return [...edges].sort((a, b) => {
    const ak = `${a.type ?? ""}|${a.source ?? ""}|${a.target ?? ""}`;
    const bk = `${b.type ?? ""}|${b.source ?? ""}|${b.target ?? ""}`;
    return ak < bk ? -1 : ak > bk ? 1 : 0;
  });
}
function validateGraphV2(input, opts) {
  if (typeof input === "object" && input !== null) {
    const raw2 = input;
    if (raw2.version !== "guild.knowledge_graph.v2") {
      return validateGraph(input);
    }
  }
  const cfg = { ...KNOWLEDGE_CONFIG_DEFAULTS, ...opts.config ?? {} };
  const { repoRoot } = opts;
  if (typeof input !== "object" || input === null) {
    return { success: false, issues: [], fatal: "Invalid input: not an object" };
  }
  const raw = input;
  const sanitized = sanitize(raw);
  const r = { ...sanitized };
  if (Array.isArray(sanitized.edges)) {
    r.edges = sanitized.edges.map((e) => {
      if (!e || typeof e !== "object") return e;
      let x = e;
      if (typeof e.type === "string" && !EDGE_TYPES_V2.has(e.type) && e.type in EDGE_TYPE_ALIASES) {
        x = { ...x, type: EDGE_TYPE_ALIASES[e.type] };
      }
      if (typeof x.direction === "string" && x.direction in DIRECTION_ALIASES) {
        x = { ...x, direction: DIRECTION_ALIASES[x.direction] };
      }
      return x;
    });
  }
  const { data: fixed, issues } = autoFix(r);
  for (const c of ["nodes", "edges", "layers", "tour"]) {
    if (c in fixed && fixed[c] !== void 0 && !Array.isArray(fixed[c])) {
      return { success: false, issues, fatal: `"${c}" must be an array when present` };
    }
  }
  const project = fixed.project;
  if (!project || typeof project !== "object" || typeof project.name !== "string") {
    return { success: false, issues, fatal: "Missing or invalid project metadata" };
  }
  const sortedRawNodes = canonicalSortNodes(
    Array.isArray(fixed.nodes) ? fixed.nodes : []
  );
  const sortedRawEdges = canonicalSortEdges(
    Array.isArray(fixed.edges) ? fixed.edges : []
  );
  const seenNodeIds = /* @__PURE__ */ new Set();
  const validNodes = [];
  for (let i = 0; i < sortedRawNodes.length; i++) {
    const n = sortedRawNodes[i];
    if (!n || typeof n.id !== "string" || typeof n.type !== "string" || typeof n.name !== "string") {
      issues.push({ level: "dropped", category: "invalid-node", message: `node at sorted-index ${i}: invalid (id/type/name) \u2014 removed` });
      continue;
    }
    if (!NODE_TYPES_V2.has(n.type)) {
      issues.push({ level: "dropped", category: "invalid-node", message: `node "${n.id}": unknown type "${n.type}" for v2 \u2014 removed` });
      continue;
    }
    if (seenNodeIds.has(n.id)) {
      issues.push({ level: "dropped", category: "duplicate-node", message: `node "${n.id}": duplicate id \u2014 removed (canonical-first wins)` });
      continue;
    }
    const isKnowledgeNode = KNOWLEDGE_NODE_TYPES_V2.has(n.type);
    if (isKnowledgeNode) {
      if (n.category === void 0 || n.category === null) {
        issues.push({ level: "dropped", category: "missing-category", message: `node "${n.id}" (${n.type}): category is required on v2 knowledge nodes \u2014 removed` });
        continue;
      }
      if (typeof n.category !== "string" || !NODE_CATEGORIES.has(n.category)) {
        issues.push({ level: "dropped", category: "invalid-category", message: `node "${n.id}" (${n.type}): invalid category "${n.category}" \u2014 removed` });
        continue;
      }
    }
    if (n.type === "topic") {
      if (typeof n.importance_score !== "number") {
        issues.push({ level: "dropped", category: "missing-importance-score", message: `topic node "${n.id}": importance_score (numeric 0-1) is required on topic nodes \u2014 removed` });
        continue;
      }
      if (n.importance_score < cfg.minTopicImportance) {
        issues.push({ level: "dropped", category: "below-importance-threshold", message: `topic node "${n.id}": importance_score ${n.importance_score} < minTopicImportance ${cfg.minTopicImportance} \u2014 removed (SC-2)` });
        continue;
      }
    }
    if (isKnowledgeNode) {
      const refs = Array.isArray(n.source_refs) ? n.source_refs : [];
      if (refs.length === 0) {
        issues.push({ level: "dropped", category: "missing-anchor", message: `node "${n.id}" (${n.type}): knowledge nodes require at least one source_ref anchor \u2014 removed (SC-12)` });
        continue;
      }
      let allResolved = true;
      for (const ref of refs) {
        if (!resolveAnchor(repoRoot, ref)) {
          allResolved = false;
          issues.push({ level: "dropped", category: "unresolvable-anchor", message: `node "${n.id}": anchor "${ref}" does not resolve at repoRoot \u2014 SC-12 violation` });
        }
      }
      if (!allResolved) {
        continue;
      }
    }
    seenNodeIds.add(n.id);
    validNodes.push(n);
  }
  if (validNodes.length === 0) {
    return { success: false, issues, fatal: "No valid nodes found in knowledge graph" };
  }
  const nodeIds = new Set(validNodes.map((n) => n.id));
  const nodeById = /* @__PURE__ */ new Map();
  for (const node of validNodes) {
    nodeById.set(node.id, node);
  }
  const seenEdgeKeys = /* @__PURE__ */ new Set();
  const validEdges = [];
  for (let i = 0; i < sortedRawEdges.length; i++) {
    const e = sortedRawEdges[i];
    if (!e || typeof e.source !== "string" || typeof e.target !== "string") {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edge at sorted-index ${i}: missing source/target \u2014 removed` });
      continue;
    }
    if (typeof e.type !== "string" || !EDGE_TYPES_V2.has(e.type)) {
      issues.push({ level: "dropped", category: "invalid-edge", message: `edge "${e.type}|${e.source}|${e.target}": unknown type for v2 \u2014 removed` });
      continue;
    }
    if (!nodeIds.has(e.source)) {
      issues.push({ level: "dropped", category: "invalid-reference", message: `edge "${e.type}|${e.source}|${e.target}": source not in nodes \u2014 removed` });
      continue;
    }
    if (!nodeIds.has(e.target)) {
      const label = e.type === "evidenced_by" ? " (SC-4)" : "";
      issues.push({ level: "dropped", category: "invalid-reference", message: `edge "${e.type}|${e.source}|${e.target}": target not in nodes \u2014 removed${label}` });
      continue;
    }
    if (e.type === "evidenced_by") {
      const targetNode = nodeById.get(e.target);
      if (targetNode) {
        const refs = Array.isArray(targetNode.source_refs) ? targetNode.source_refs : [];
        let targetAnchorResolved = refs.length === 0;
        if (KNOWLEDGE_NODE_TYPES_V2.has(targetNode.type)) {
          targetAnchorResolved = refs.some((ref) => resolveAnchor(repoRoot, ref));
        } else {
          if (refs.length > 0) {
            targetAnchorResolved = resolveAnchor(repoRoot, refs[0]);
          } else {
            targetAnchorResolved = true;
          }
        }
        if (!targetAnchorResolved) {
          issues.push({ level: "dropped", category: "evidenced-by-anchor-broken", message: `edge evidenced_by target "${e.target}": no source_ref resolves at repoRoot \u2014 removed (SC-4 global)` });
          continue;
        }
      }
    }
    const eKey = `${e.type}|${e.source}|${e.target}`;
    if (seenEdgeKeys.has(eKey)) {
      issues.push({ level: "dropped", category: "duplicate-edge", message: `edge "${eKey}": duplicate \u2014 removed (canonical-first wins)` });
      continue;
    }
    seenEdgeKeys.add(eKey);
    validEdges.push(e);
  }
  const subtopicErr = validateSubtopicGraph(validEdges, nodeIds, cfg.maxDepth, cfg.maxBranching);
  if (subtopicErr !== null) {
    return {
      success: false,
      issues: [...issues, { level: "fatal", category: "invariant-violation", message: subtopicErr }],
      fatal: subtopicErr
    };
  }
  const flowStepEdges = validEdges.filter((e) => e.type === "flow_step");
  if (flowStepEdges.length > 1) {
    const neighbours = /* @__PURE__ */ new Map();
    for (const edge of flowStepEdges) {
      if (!neighbours.has(edge.source)) neighbours.set(edge.source, /* @__PURE__ */ new Set());
      if (!neighbours.has(edge.target)) neighbours.set(edge.target, /* @__PURE__ */ new Set());
      neighbours.get(edge.source).add(edge.target);
      neighbours.get(edge.target).add(edge.source);
    }
    const componentByNode = /* @__PURE__ */ new Map();
    let component = 0;
    for (const start of neighbours.keys()) {
      if (componentByNode.has(start)) continue;
      const queue = [start];
      componentByNode.set(start, component);
      for (let cursor = 0; cursor < queue.length; cursor++) {
        const node = queue[cursor];
        for (const neighbour of neighbours.get(node) ?? []) {
          if (!componentByNode.has(neighbour)) {
            componentByNode.set(neighbour, component);
            queue.push(neighbour);
          }
        }
      }
      component++;
    }
    const componentEdges = /* @__PURE__ */ new Map();
    for (let i = 0; i < flowStepEdges.length; i++) {
      const edge = flowStepEdges[i];
      const componentId = componentByNode.get(edge.source);
      const entries = componentEdges.get(componentId) ?? [];
      entries.push({ edge, position: i });
      componentEdges.set(componentId, entries);
    }
    for (const [componentId, entries] of componentEdges) {
      const outDegree = /* @__PURE__ */ new Map();
      for (const { edge } of entries) {
        outDegree.set(edge.source, (outDegree.get(edge.source) ?? 0) + 1);
      }
      if ([...outDegree.values()].some((degree) => degree > 1)) continue;
      for (let i = 1; i < entries.length; i++) {
        const previous = entries[i - 1];
        const current = entries[i];
        if (current.edge.weight < previous.edge.weight) {
          const msg = `flow_step edges are not monotone in linear flow component ${componentId}: weight at position ${current.position} (${current.edge.weight}) < position ${previous.position} (${previous.edge.weight}) \u2014 v2 invariant violation`;
          return {
            success: false,
            issues: [...issues, { level: "fatal", category: "non-monotone-flow-step", message: msg }],
            fatal: msg
          };
        }
      }
    }
  }
  const validLayers = [];
  const nodeInLayer = /* @__PURE__ */ new Map();
  for (let i = 0; i < (fixed.layers ?? []).length; i++) {
    const l = fixed.layers[i];
    if (l && typeof l.id === "string" && typeof l.name === "string" && Array.isArray(l.nodeIds)) {
      const filteredNodeIds = [];
      for (const nid of l.nodeIds) {
        if (!nodeIds.has(nid)) continue;
        const node = nodeById.get(nid);
        if (node && node.type === "file") {
          if (nodeInLayer.has(nid)) {
            issues.push({
              level: "dropped",
              category: "file-in-multiple-layers",
              message: `file node "${nid}" appears in layer "${l.id}" but already assigned to layer "${nodeInLayer.get(nid)}" \u2014 removed from second layer`
            });
            continue;
          }
          nodeInLayer.set(nid, l.id);
        }
        filteredNodeIds.push(nid);
      }
      validLayers.push({
        id: l.id,
        name: l.name,
        description: typeof l.description === "string" ? l.description : "",
        nodeIds: filteredNodeIds
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-layer", message: `layers[${i}]: invalid \u2014 removed` });
    }
  }
  for (const node of validNodes) {
    if (node.type === "file" && !nodeInLayer.has(node.id)) {
      const msg = `file node "${node.id}" is not assigned to any layer \u2014 file-in-exactly-one-layer invariant violated`;
      return {
        success: false,
        issues: [...issues, { level: "fatal", category: "file-in-zero-layers", message: msg }],
        fatal: msg
      };
    }
  }
  const validTour = [];
  for (let i = 0; i < (fixed.tour ?? []).length; i++) {
    const t = fixed.tour[i];
    if (t && typeof t.title === "string" && Array.isArray(t.nodeIds)) {
      validTour.push({
        order: typeof t.order === "number" ? t.order : i,
        title: t.title,
        description: typeof t.description === "string" ? t.description : "",
        nodeIds: t.nodeIds.filter((x) => nodeIds.has(x)),
        ...typeof t.languageLesson === "string" ? { languageLesson: t.languageLesson } : {}
      });
    } else {
      issues.push({ level: "dropped", category: "invalid-tour-step", message: `tour[${i}]: invalid \u2014 removed` });
    }
  }
  const graph = {
    version: "guild.knowledge_graph.v2",
    kind: "knowledge",
    generated_from_commit: typeof fixed.generated_from_commit === "string" ? fixed.generated_from_commit : "unknown",
    project: {
      name: project.name,
      description: typeof project.description === "string" ? project.description : ""
    },
    nodes: validNodes,
    edges: validEdges,
    layers: validLayers,
    tour: validTour
  };
  if (isKnowledgeTierRecord(raw.knowledge_tier)) graph.knowledge_tier = raw.knowledge_tier;
  return { success: true, data: graph, issues };
}
function isKnowledgeTierRecord(x) {
  const r = x;
  return !!r && typeof r === "object" && Array.isArray(r.node_ids) && r.node_ids.every((id) => typeof id === "string") && Array.isArray(r.edges) && r.edges.every((e) => Array.isArray(e) && e.length === 3 && e.every((s) => typeof s === "string"));
}

// scripts/learn/lib/structural.ts
var STRUCTURAL_EXTRACTOR = "structural-v1";
var STRUCTURAL_NODE_TYPES = sealSet(["file", "function", "class"], "STRUCTURAL_NODE_TYPES");
var STRUCTURAL_EDGE_TYPES = sealSet([
  "contains",
  "imports",
  "calls",
  "inherits",
  "implements"
], "STRUCTURAL_EDGE_TYPES");
var STRUCTURAL_PROFILE_KEYS = Object.freeze([
  // size (3)
  "loc",
  "sloc",
  "comment_lines",
  // control flow (12)
  "if_count",
  "else_count",
  "for_count",
  "while_count",
  "switch_count",
  "case_count",
  "try_count",
  "catch_count",
  "return_count",
  "throw_count",
  "break_continue_count",
  "ternary_count",
  // boolean / async data flow (2)
  "logical_op_count",
  "await_count",
  // nesting (1)
  "max_nesting_depth",
  // data flow (4)
  "param_count",
  "call_count",
  "assignment_count",
  "decl_count",
  // aggregate + Halstead-lite (3)
  "branch_count",
  "distinct_identifiers",
  "token_count"
]);
var STRUCTURAL_CACHE_VERSION = `${STRUCTURAL_EXTRACTOR}|sp:${STRUCTURAL_PROFILE_KEYS.length}|cfg:3`;
function canonicalize(g) {
  const nodes = [...g.nodes].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const edges = [...g.edges].sort((a, b) => {
    const ak = `${a.type}|${a.source}|${a.target}`;
    const bk = `${b.type}|${b.source}|${b.target}`;
    if (ak !== bk) return ak < bk ? -1 : 1;
    const at = JSON.stringify([a.type, a.source, a.target]);
    const bt = JSON.stringify([b.type, b.source, b.target]);
    return at < bt ? -1 : at > bt ? 1 : 0;
  });
  return { nodes, edges };
}
function structuralSubset(g) {
  const isStructural = (x) => x.extractor === STRUCTURAL_EXTRACTOR || x.structural === true;
  return canonicalize({
    nodes: g.nodes.filter((n) => isStructural(n)),
    edges: g.edges.filter((e) => isStructural(e))
  });
}

// scripts/learn/lib/publish.ts
var GRAPH_ARTIFACT = "knowledge-graph.json";
var RECALL_ARTIFACT = "knowledge-recall.json";
function parse2(b) {
  if (!b) return null;
  try {
    return JSON.parse(b.toString("utf8"));
  } catch {
    return null;
  }
}
var ANNOTATIONS = ["component", "domain"];
var isStructuralNode = (n) => {
  const r = n;
  return r.extractor === STRUCTURAL_EXTRACTOR || r.structural === true;
};
function structuralView(g) {
  const sub = structuralSubset({ nodes: g?.nodes ?? [], edges: g?.edges ?? [] });
  return {
    nodes: sub.nodes.map((n) => {
      const c = { ...n };
      for (const k of ANNOTATIONS) delete c[k];
      return c;
    }),
    edges: sub.edges
  };
}
function semanticView(g) {
  const nodes = (g?.nodes ?? []).filter((n) => n.extractor !== STRUCTURAL_EXTRACTOR).map((n) => {
    const c = { ...n };
    if (c.structural === true) {
      delete c.structural;
      delete c.sp;
      delete c.language;
    }
    return c;
  }).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const edges = (g?.edges ?? []).filter((e) => e.extractor !== STRUCTURAL_EXTRACTOR && e.structural !== true).map((e) => JSON.stringify([e.type, e.source, e.target, e])).sort();
  const labels = (g?.nodes ?? []).filter(isStructuralNode).map((n) => {
    const r = n;
    return [r.id, ...ANNOTATIONS.map((k) => r[k] ?? null)];
  }).filter((row) => row.slice(1).some((v) => v !== null)).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return { nodes, edges, labels, layers: g?.layers ?? [], tour: g?.tour ?? [] };
}
function nodeMap(g) {
  return new Map((g?.nodes ?? []).map((n) => [String(n.id), n]));
}
var stripStamps = (n) => {
  const c = { ...n };
  delete c.structural;
  delete c.sp;
  delete c.language;
  return c;
};
function semanticLoss(destination, next) {
  if (!destination) return null;
  const after = nodeMap(next);
  for (const n of destination.nodes ?? []) {
    const r = n;
    const a = after.get(String(r.id));
    if (r.extractor !== STRUCTURAL_EXTRACTOR) {
      if (!a) return `semantic node ${String(r.id)} removed`;
      if (JSON.stringify(basisDigest(stripStamps(r))) !== JSON.stringify(basisDigest(stripStamps(a)))) return `semantic node ${String(r.id)} changed`;
    }
    if (a) {
      for (const k of ANNOTATIONS) if (r[k] !== void 0 && a[k] !== r[k]) return `label ${k} on ${String(r.id)} changed`;
    }
  }
  const key = (e) => JSON.stringify([e.source, e.target]);
  const edges = new Set((next?.edges ?? []).map(key));
  for (const e of destination.edges ?? []) {
    const r = e;
    if (r.extractor === STRUCTURAL_EXTRACTOR || r.structural === true) continue;
    if (after.has(e.source) && after.has(e.target) && !edges.has(key(e))) return `semantic edge ${key(e)} removed`;
  }
  return null;
}
function structuralLoss(destination, next) {
  if (!destination) return null;
  const before = structuralView(destination);
  const after = structuralView(next);
  const nodes = new Map(after.nodes.map((n) => [String(n.id), basisDigest(n)]));
  for (const n of before.nodes) {
    const h = nodes.get(String(n.id));
    if (!h) return `structural node ${String(n.id)} removed`;
    if (h !== basisDigest(n)) return `structural node ${String(n.id)} changed`;
  }
  const edges = new Set(after.edges.map((e) => JSON.stringify([e.source, e.target, e.type])));
  for (const e of before.edges) if (!edges.has(JSON.stringify([e.source, e.target, e.type]))) return `structural edge ${e.source}->${e.target} removed`;
  return null;
}
var LEARN_LAYERS = Object.freeze({
  structural_graph: { artifact: GRAPH_ARTIFACT, digest: (a) => basisDigest(structuralView(parse2(a[GRAPH_ARTIFACT]))) },
  semantic_graph: { artifact: GRAPH_ARTIFACT, digest: (a) => basisDigest(semanticView(parse2(a[GRAPH_ARTIFACT]))) },
  recall: {
    artifact: RECALL_ARTIFACT,
    digest: (a) => basisDigest(a[RECALL_ARTIFACT] ? a[RECALL_ARTIFACT].toString("base64") : null)
  }
});
function baseFrom(pinned, t) {
  if (pinned) {
    const bypassed = exportProvenance(t.indexesDir, GRAPH_ARTIFACT).provenance === "bypassed";
    return { pinned, graph: parse2(pinned.artifacts[GRAPH_ARTIFACT]), recall: pinned.artifacts[RECALL_ARTIFACT] ?? null, bypassed_export: bypassed };
  }
  let graph = null;
  try {
    graph = JSON.parse(fs17.readFileSync(path22.join(t.indexesDir, GRAPH_ARTIFACT), "utf8"));
  } catch {
    graph = null;
  }
  return { pinned: null, graph, recall: null, bypassed_export: false };
}
function readLearnBase(t) {
  return baseFrom(readPublication(t.indexesDir), t);
}
function jsonBytes(data) {
  return JSON.stringify(data, null, 2) + "\n";
}
function encode(artifacts) {
  const out = {};
  for (const [k, v] of Object.entries(artifacts)) out[k] = Buffer.isBuffer(v) ? v : typeof v === "string" ? v : jsonBytes(v);
  return out;
}
function publishBuilt(t, opts) {
  const basis = opts.basis;
  const ownerId = sourceWorktreeId(t.repoRoot);
  const rebase = opts.rebase;
  const structuralOnly = opts.channels.every((c) => c === "structural_graph");
  const touchesGraph = opts.channels.some((c) => c === "structural_graph" || c === "semantic_graph");
  return publishGeneration({
    indexesDir: t.indexesDir,
    identity: { source_id: ownerId, durable_owner_source_id: ownerId, publication_scope_source_id: ownerId },
    layers: LEARN_LAYERS,
    channels: opts.channels,
    base: opts.base.pinned?.pointer ?? null,
    basis,
    observe: () => computeLearnSourceBasis(t.sourceRoot),
    artifacts: encode(opts.artifacts),
    rebase: rebase ? (cur) => encode(rebase(baseFrom(cur, t))) : void 0,
    provenance: opts.provenance,
    provenanceReason: opts.provenanceReason,
    preserve: structuralOnly ? (dest, next) => semanticLoss(parse2(dest?.[GRAPH_ARTIFACT]), parse2(next[GRAPH_ARTIFACT])) : touchesGraph ? (dest, next) => structuralLoss(parse2(dest?.[GRAPH_ARTIFACT]), parse2(next[GRAPH_ARTIFACT])) : void 0,
    exports: [GRAPH_ARTIFACT, RECALL_ARTIFACT],
    // K04: the owner's decision refs and replan signals ride on every generation.
    decisions: () => decisionPublicationRefs(durableGuildDir(t.repoRoot)),
    lockTimeoutMs: opts.lockTimeoutMs
  });
}
function publishLearnArtifacts(t, opts) {
  if (opts.base && !opts.basis) throw new Error("publishLearnArtifacts: a supplied base needs the basis taken before it was read");
  const basis = opts.basis ?? computeLearnSourceBasis(t.sourceRoot);
  const base = opts.base ?? readLearnBase(t);
  return publishBuilt(t, { ...opts, basis, base, artifacts: opts.build(base), rebase: opts.rebase === false ? void 0 : opts.build });
}
function assertPublished(r, who) {
  if (r.status === "published") return r;
  throw new Error(`[${who}] publication refused (${r.reason}): ${r.detail}`);
}
function learnTarget(gp) {
  return { indexesDir: gp.indexesDir, repoRoot: gp.repoRoot, sourceRoot: gp.sourceRoot };
}
var PUBLICATION_WRITERS = deepFreeze([
  { file: "scripts/learn/extract-structural.ts", channels: ["structural_graph"], rebase: true },
  { file: "scripts/learn/resolve-calls.ts", channels: ["structural_graph"], rebase: true },
  { file: "scripts/learn/assign-layers.ts", channels: ["semantic_graph"], rebase: true },
  { file: "scripts/learn/build-tour.ts", channels: ["semantic_graph"], rebase: true },
  { file: "scripts/learn/derive-domain.ts", channels: ["semantic_graph"], rebase: true },
  // Whole-graph replacements: a moved destination is refused, never rebased over.
  { file: "scripts/learn/validate-graph.ts", channels: ["semantic_graph"], rebase: false },
  { file: "scripts/learn/knowledge-orchestrator.ts", channels: ["semantic_graph", "recall"], rebase: false },
  { file: "scripts/learn/write-knowledge-links.ts", channels: ["recall"], rebase: false }
]);
var NON_LAYER_WRITERS = deepFreeze([
  { file: "scripts/learn/lib/publish.ts", writes: "explicit --in/--out stage targets (not published)" },
  { file: "scripts/learn/lib/paths.ts", writes: "writeJson helper; no artifact path of its own" },
  { file: "src/domains/knowledge/publish/publication.ts", writes: "the generation store and legacy exports" },
  { file: "scripts/learn/analyze-structural.ts", writes: "understand-partial-graph.json (validate-graph input)" },
  { file: "scripts/learn/diff-learn.ts", writes: "runs/<id>/diff-learn.json" },
  { file: "scripts/learn/k-stage-staleness.ts", writes: "the K-stage fingerprint store" },
  { file: "src/domains/knowledge/context/working-set.ts", writes: "the working-set card" },
  { file: "src/domains/config/capability/profile-emit.ts", writes: "capability profile receipts (reads the graph)" },
  { file: "scripts/dashboard-launch.ts", writes: "dashboard launch state" },
  { file: "scripts/lint/layout-laws.ts", writes: "lint reports (names the artifacts in a scope rule)" }
]);

// scripts/learn/validate-graph.ts
var KNOWLEDGE_GRAPH_V2 = "guild.knowledge_graph.v2";
function isV2Input(input) {
  return typeof input === "object" && input !== null && input["version"] === KNOWLEDGE_GRAPH_V2;
}
function isV2Result(data) {
  return typeof data === "object" && data !== null && data["version"] === KNOWLEDGE_GRAPH_V2;
}
function validateWithDispatch(input, repoRoot) {
  if (isV2Input(input)) {
    return validateGraphV2(input, { repoRoot });
  }
  return validateGraph(input);
}
function checkDowngradeGuard(knowledgeGraphPath, resultData, force) {
  const existing = readJson2(knowledgeGraphPath);
  const onDiskVersion = typeof existing?.["version"] === "string" ? existing["version"] : void 0;
  const onDiskIsV2 = onDiskVersion === KNOWLEDGE_GRAPH_V2;
  const resultIsV2 = isV2Result(resultData);
  if (onDiskIsV2 && !resultIsV2 && !force) {
    return { refused: true, onDiskVersion };
  }
  return { refused: false, onDiskVersion };
}
function main() {
  const argv = process.argv.slice(2);
  const cwd = parseCwd(argv);
  ensureStorageLayout(cwd, { detectOnly: true });
  const gp = guildPaths(cwd);
  const dry = hasFlag(argv, "dry");
  const basis = dry ? null : computeLearnSourceBasis(gp.sourceRoot);
  const learnBase = dry ? null : readLearnBase(learnTarget(gp));
  let input;
  if (hasFlag(argv, "stdin")) {
    input = JSON.parse(fs18.readFileSync(0, "utf8"));
  } else {
    const inPath = parseFlag(argv, "in");
    const resolved = inPath ? path23.resolve(cwd, inPath) : gp.partialGraph;
    if (inPath) assertNotLegacyIndexTarget(gp.repoRoot, resolved, "validate-graph");
    input = readJson2(resolved);
    if (input === null) {
      process.stderr.write(`[validate] ERROR: cannot read input graph ${resolved}
`);
      process.exit(2);
    }
  }
  if (input && typeof input === "object") delete input._merge_report;
  const dispatchedV2 = isV2Input(input);
  const result = validateWithDispatch(input, gp.sourceRoot);
  const counts = result.issues.reduce((m, i) => {
    m[i.level] = (m[i.level] ?? 0) + 1;
    return m;
  }, {});
  if (!result.success || !result.data) {
    process.stderr.write(`[validate] FATAL: ${result.fatal}
`);
    process.stdout.write(JSON.stringify({ success: false, fatal: result.fatal, issues: result.issues }, null, 2) + "\n");
    process.exit(2);
  }
  process.stderr.write(
    `[validate] OK (${dispatchedV2 ? "v2" : "v1"}) \xB7 nodes=${result.data.nodes.length} edges=${result.data.edges.length} layers=${result.data.layers.length} \xB7 auto-corrected=${counts["auto-corrected"] ?? 0} dropped=${counts["dropped"] ?? 0}
`
  );
  const force = hasFlag(argv, "force");
  if (!dry) {
    const guard = checkDowngradeGuard(gp.knowledgeGraph, result.data, force);
    if (guard.refused) {
      const msg = `[validate] REFUSED: on-disk knowledge-graph.json is ${guard.onDiskVersion} (carries the knowledge tier \u2014 wiki_page/topic/diagram nodes + knowledge edges) but this run resolved a non-v2 result, which would silently strip that tier. Re-run the knowledge finalize (learn-knowledge) instead of this CLI, or pass --force to downgrade deliberately.
`;
      process.stderr.write(msg);
      process.stdout.write(
        JSON.stringify(
          { success: false, refused: "v2-downgrade-guard", onDiskVersion: guard.onDiskVersion },
          null,
          2
        ) + "\n"
      );
      process.exit(2);
    }
    if (guard.onDiskVersion === KNOWLEDGE_GRAPH_V2 && !isV2Result(result.data) && force) {
      process.stderr.write(
        `[validate] WARNING: --force downgrading on-disk ${guard.onDiskVersion} knowledge-graph.json to a non-v2 result \u2014 the knowledge tier will be lost.
`
      );
    }
  }
  if (!dry) {
    try {
      const data = result.data;
      assertPublished(
        publishLearnArtifacts(learnTarget(gp), { channels: ["semantic_graph"], provenance: { semantic_graph: "ingested" }, base: learnBase, basis, build: () => ({ [GRAPH_ARTIFACT]: data }), rebase: false }),
        "validate"
      );
    } catch (err) {
      process.stderr.write(`${String(err.message ?? err)}
`);
      process.exit(2);
    }
    process.stderr.write(`[validate] \u2192 ${path23.relative(gp.repoRoot, gp.knowledgeGraph)}
`);
  }
  if (hasFlag(argv, "print")) {
    process.stdout.write(JSON.stringify({ data: result.data, issues: result.issues }, null, 2) + "\n");
  } else {
    process.stdout.write(
      dry ? "validated (dry-run)\n" : path23.relative(gp.repoRoot, gp.knowledgeGraph) + "\n"
    );
  }
}
if (require.main === module) {
  main();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KNOWLEDGE_GRAPH_V2,
  checkDowngradeGuard,
  isV2Input,
  isV2Result,
  validateWithDispatch
});

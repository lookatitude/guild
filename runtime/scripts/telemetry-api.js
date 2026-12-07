if (require.main === module) { const a = process.argv.slice(2), e = a.indexOf("--"); if ((e < 0 ? a : a.slice(0, e)).some((x) => x === "--help" || x === "-h")) { require("fs").writeSync(1, "usage: none. runtime/scripts/telemetry-api.js is a library bundle other runtime scripts require; it is not a CLI.\n"); process.exit(0); } }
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
      let result2 = "";
      for (let cycle = 0; cycle < count; cycle += 1) {
        result2 += string;
      }
      return result2;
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
      let result2 = "";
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
        result2 = common.repeat(" ", options.indent) + padStart((mark.line - i + 1).toString(), lineNoLength) + " | " + line2.str + "\n" + result2;
      }
      const line = getLine(mark.buffer, lineStarts[foundLineNo], lineEnds[foundLineNo], mark.position, maxLineLength);
      result2 += common.repeat(" ", options.indent) + padStart((mark.line + 1).toString(), lineNoLength) + " | " + line.str + "\n";
      result2 += common.repeat("-", options.indent + lineNoLength + 3 + line.pos) + "^\n";
      for (let i = 1; i <= options.linesAfter; i++) {
        if (foundLineNo + i >= lineEnds.length) break;
        const line2 = getLine(
          mark.buffer,
          lineStarts[foundLineNo + i],
          lineEnds[foundLineNo + i],
          mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo + i]),
          maxLineLength
        );
        result2 += common.repeat(" ", options.indent) + padStart((mark.line + i + 1).toString(), lineNoLength) + " | " + line2.str + "\n";
      }
      return result2.replace(/\n$/, "");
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
      const result2 = {};
      if (map !== null) {
        Object.keys(map).forEach(function(style) {
          map[style].forEach(function(alias) {
            result2[String(alias)] = style;
          });
        });
      }
      return result2;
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
      const result2 = [];
      schema[name].forEach(function(currentType) {
        let newIndex = result2.length;
        result2.forEach(function(previousType, previousIndex) {
          if (previousType.tag === currentType.tag && previousType.kind === currentType.kind && previousType.multi === currentType.multi) {
            newIndex = previousIndex;
          }
        });
        result2[newIndex] = currentType;
      });
      return result2;
    }
    function compileMap() {
      const result2 = {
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
          result2.multi[type.kind].push(type);
          result2.multi["fallback"].push(type);
        } else {
          result2[type.kind][type.tag] = result2["fallback"][type.tag] = type;
        }
      }
      for (let index = 0, length = arguments.length; index < length; index += 1) {
        arguments[index].forEach(collectType);
      }
      return result2;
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
      const result2 = Object.create(Schema.prototype);
      result2.implicit = (this.implicit || []).concat(implicit);
      result2.explicit = (this.explicit || []).concat(explicit);
      result2.compiledImplicit = compileList(result2, "implicit");
      result2.compiledExplicit = compileList(result2, "explicit");
      result2.compiledTypeMap = compileMap(result2.compiledImplicit, result2.compiledExplicit);
      return result2;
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
    function isNull(object2) {
      return object2 === null;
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
    function isBoolean(object2) {
      return Object.prototype.toString.call(object2) === "[object Boolean]";
    }
    module2.exports = new Type("tag:yaml.org,2002:bool", {
      kind: "scalar",
      resolve: resolveYamlBoolean,
      construct: constructYamlBoolean,
      predicate: isBoolean,
      represent: {
        lowercase: function(object2) {
          return object2 ? "true" : "false";
        },
        uppercase: function(object2) {
          return object2 ? "TRUE" : "FALSE";
        },
        camelcase: function(object2) {
          return object2 ? "True" : "False";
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
    function isInteger(object2) {
      return Object.prototype.toString.call(object2) === "[object Number]" && (object2 % 1 === 0 && !common.isNegativeZero(object2));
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
    function representYamlFloat(object2, style) {
      if (isNaN(object2)) {
        switch (style) {
          case "lowercase":
            return ".nan";
          case "uppercase":
            return ".NAN";
          case "camelcase":
            return ".NaN";
        }
      } else if (Number.POSITIVE_INFINITY === object2) {
        switch (style) {
          case "lowercase":
            return ".inf";
          case "uppercase":
            return ".INF";
          case "camelcase":
            return ".Inf";
        }
      } else if (Number.NEGATIVE_INFINITY === object2) {
        switch (style) {
          case "lowercase":
            return "-.inf";
          case "uppercase":
            return "-.INF";
          case "camelcase":
            return "-.Inf";
        }
      } else if (common.isNegativeZero(object2)) {
        return "-0.0";
      }
      const res = object2.toString(10);
      return SCIENTIFIC_WITHOUT_DOT.test(res) ? res.replace("e", ".e") : res;
    }
    function isFloat(object2) {
      return Object.prototype.toString.call(object2) === "[object Number]" && (object2 % 1 !== 0 || common.isNegativeZero(object2));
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
    function representYamlTimestamp(object2) {
      return object2.toISOString();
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
      const result2 = [];
      for (let idx = 0; idx < max; idx++) {
        if (idx % 4 === 0 && idx) {
          result2.push(bits >> 16 & 255);
          result2.push(bits >> 8 & 255);
          result2.push(bits & 255);
        }
        bits = bits << 6 | map.indexOf(input.charAt(idx));
      }
      const tailbits = max % 4 * 6;
      if (tailbits === 0) {
        result2.push(bits >> 16 & 255);
        result2.push(bits >> 8 & 255);
        result2.push(bits & 255);
      } else if (tailbits === 18) {
        result2.push(bits >> 10 & 255);
        result2.push(bits >> 2 & 255);
      } else if (tailbits === 12) {
        result2.push(bits >> 4 & 255);
      }
      return new Uint8Array(result2);
    }
    function representYamlBinary(object2) {
      let result2 = "";
      let bits = 0;
      const max = object2.length;
      const map = BASE64_MAP;
      for (let idx = 0; idx < max; idx++) {
        if (idx % 3 === 0 && idx) {
          result2 += map[bits >> 18 & 63];
          result2 += map[bits >> 12 & 63];
          result2 += map[bits >> 6 & 63];
          result2 += map[bits & 63];
        }
        bits = (bits << 8) + object2[idx];
      }
      const tail = max % 3;
      if (tail === 0) {
        result2 += map[bits >> 18 & 63];
        result2 += map[bits >> 12 & 63];
        result2 += map[bits >> 6 & 63];
        result2 += map[bits & 63];
      } else if (tail === 2) {
        result2 += map[bits >> 10 & 63];
        result2 += map[bits >> 4 & 63];
        result2 += map[bits << 2 & 63];
        result2 += map[64];
      } else if (tail === 1) {
        result2 += map[bits >> 2 & 63];
        result2 += map[bits << 4 & 63];
        result2 += map[64];
        result2 += map[64];
      }
      return result2;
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
      const object2 = data;
      for (let index = 0, length = object2.length; index < length; index += 1) {
        const pair = object2[index];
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
      const object2 = data;
      const result2 = new Array(object2.length);
      for (let index = 0, length = object2.length; index < length; index += 1) {
        const pair = object2[index];
        if (_toString.call(pair) !== "[object Object]") return false;
        const keys = Object.keys(pair);
        if (keys.length !== 1) return false;
        result2[index] = [keys[0], pair[keys[0]]];
      }
      return true;
    }
    function constructYamlPairs(data) {
      if (data === null) return [];
      const object2 = data;
      const result2 = new Array(object2.length);
      for (let index = 0, length = object2.length; index < length; index += 1) {
        const pair = object2[index];
        const keys = Object.keys(pair);
        result2[index] = [keys[0], pair[keys[0]]];
      }
      return result2;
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
      const object2 = data;
      for (const key in object2) {
        if (_hasOwnProperty.call(object2, key)) {
          if (object2[key] !== null) return false;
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
    function setProperty(object2, key, value) {
      if (key === "__proto__") {
        Object.defineProperty(object2, key, {
          configurable: true,
          enumerable: true,
          writable: true,
          value
        });
      } else {
        object2[key] = value;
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
      const result2 = {};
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
        result2[tag] = style;
      }
      return result2;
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
      let result2 = "";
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
        if (line.length && line !== "\n") result2 += ind;
        result2 += line;
      }
      return result2;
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
      let plain2 = isPlainSafeFirst(codePointAt(string, 0)) && isPlainSafeLast(codePointAt(string, string.length - 1));
      if (singleLineOnly || forceQuotes) {
        for (i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
          char = codePointAt(string, i);
          if (!isPrintable(char)) {
            return STYLE_DOUBLE;
          }
          plain2 = plain2 && isPlainSafe2(char, prevChar, inblock);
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
          plain2 = plain2 && isPlainSafe2(char, prevChar, inblock);
          prevChar = char;
        }
        hasFoldableLine = hasFoldableLine || shouldTrackWidth && (i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ");
      }
      if (!hasLineBreak && !hasFoldableLine) {
        if (plain2 && !forceQuotes && !testAmbiguousType(string)) {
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
      let result2 = (function() {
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
        result2 += prefix + (!prevMoreIndented && !moreIndented && line !== "" ? "\n" : "") + foldLine(line, width);
        prevMoreIndented = moreIndented;
      }
      return result2;
    }
    function foldLine(line, width) {
      if (line === "" || line[0] === " ") return line;
      const breakRe = / [^ ]/g;
      let match;
      let start = 0;
      let end;
      let curr = 0;
      let next = 0;
      let result2 = "";
      while (match = breakRe.exec(line)) {
        next = match.index;
        if (next - start > width) {
          end = curr > start ? curr : next;
          result2 += "\n" + line.slice(start, end);
          start = end + 1;
        }
        curr = next;
      }
      result2 += "\n";
      if (line.length - start > width && curr > start) {
        result2 += line.slice(start, curr) + "\n" + line.slice(curr + 1);
      } else {
        result2 += line.slice(start);
      }
      return result2.slice(1);
    }
    function escapeString(string) {
      let result2 = "";
      let char = 0;
      for (let i = 0; i < string.length; char >= 65536 ? i += 2 : i++) {
        char = codePointAt(string, i);
        const escapeSeq = ESCAPE_SEQUENCES[char];
        if (!escapeSeq && isPrintable(char)) {
          result2 += string[i];
          if (char >= 65536) result2 += string[i + 1];
        } else {
          result2 += escapeSeq || encodeHex(char);
        }
      }
      return result2;
    }
    function writeFlowSequence(state, level, object2) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object2.length; index < length; index += 1) {
        let value = object2[index];
        if (state.replacer) {
          value = state.replacer.call(object2, String(index), value);
        }
        if (writeNode(state, level, value, false, false) || typeof value === "undefined" && writeNode(state, level, null, false, false)) {
          if (_result !== "") _result += "," + (!state.condenseFlow ? " " : "");
          _result += state.dump;
        }
      }
      state.tag = _tag;
      state.dump = "[" + _result + "]";
    }
    function writeBlockSequence(state, level, object2, compact) {
      let _result = "";
      const _tag = state.tag;
      for (let index = 0, length = object2.length; index < length; index += 1) {
        let value = object2[index];
        if (state.replacer) {
          value = state.replacer.call(object2, String(index), value);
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
    function writeFlowMapping(state, level, object2) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object2);
      for (let index = 0, length = objectKeyList.length; index < length; index += 1) {
        let pairBuffer = "";
        if (_result !== "") pairBuffer += ", ";
        if (state.condenseFlow) pairBuffer += '"';
        const objectKey = objectKeyList[index];
        let objectValue = object2[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object2, objectKey, objectValue);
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
    function writeBlockMapping(state, level, object2, compact) {
      let _result = "";
      const _tag = state.tag;
      const objectKeyList = Object.keys(object2);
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
        let objectValue = object2[objectKey];
        if (state.replacer) {
          objectValue = state.replacer.call(object2, objectKey, objectValue);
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
    function detectType(state, object2, explicit) {
      const typeList = explicit ? state.explicitTypes : state.implicitTypes;
      for (let index = 0, length = typeList.length; index < length; index += 1) {
        const type = typeList[index];
        if ((type.instanceOf || type.predicate) && (!type.instanceOf || typeof object2 === "object" && object2 instanceof type.instanceOf) && (!type.predicate || type.predicate(object2))) {
          if (explicit) {
            if (type.multi && type.representName) {
              state.tag = type.representName(object2);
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
              _result = type.represent(object2, style);
            } else if (_hasOwnProperty.call(type.represent, style)) {
              _result = type.represent[style](object2, style);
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
    function writeNode(state, level, object2, block, compact, iskey, isblockseq) {
      state.tag = null;
      state.dump = object2;
      if (!detectType(state, object2, false)) {
        detectType(state, object2, true);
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
        duplicateIndex = state.duplicates.indexOf(object2);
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
    function getDuplicateReferences(object2, state) {
      const objects = [];
      const duplicatesIndexes = [];
      inspectNode(object2, objects, duplicatesIndexes);
      const length = duplicatesIndexes.length;
      for (let index = 0; index < length; index += 1) {
        state.duplicates.push(objects[duplicatesIndexes[index]]);
      }
      state.usedDuplicates = new Array(length);
    }
    function inspectNode(object2, objects, duplicatesIndexes) {
      if (object2 !== null && typeof object2 === "object") {
        const index = objects.indexOf(object2);
        if (index !== -1) {
          if (duplicatesIndexes.indexOf(index) === -1) {
            duplicatesIndexes.push(index);
          }
        } else {
          objects.push(object2);
          if (Array.isArray(object2)) {
            for (let i = 0, length = object2.length; i < length; i += 1) {
              inspectNode(object2[i], objects, duplicatesIndexes);
            }
          } else {
            const objectKeyList = Object.keys(object2);
            for (let i = 0, length = objectKeyList.length; i < length; i += 1) {
              inspectNode(object2[objectKeyList[i]], objects, duplicatesIndexes);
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

// src/domains/telemetry/index.ts
var index_exports = {};
__export(index_exports, {
  ANALYSIS_EVENT_CLASSES: () => ANALYSIS_EVENT_CLASSES,
  DEBUG_BUNDLE_SECTION_KINDS: () => DEBUG_BUNDLE_SECTION_KINDS,
  EVENT_LOG_SIDECAR_MAX_BYTES: () => SIDECAR_MAX_BYTES3,
  EVENT_TYPES: () => EVENT_TYPES,
  GUILD_TRACE_SCHEMA_VERSIONS: () => GUILD_TRACE_SCHEMA_VERSIONS,
  HOOK_EVENT_NAMES: () => HOOK_EVENT_NAMES,
  JOURNAL_LOCK_MAX_ATTEMPTS: () => JOURNAL_LOCK_MAX_ATTEMPTS,
  JOURNAL_LOCK_WAIT_MS: () => JOURNAL_LOCK_WAIT_MS,
  JournalAuthorityDetachedError: () => JournalAuthorityDetachedError,
  JournalIdentityError: () => JournalIdentityError,
  LANE_ID_RE: () => LANE_ID_RE,
  MH06_OWNER_KEY: () => MH06_OWNER_KEY,
  MH06_PACKET_SCHEMA: () => MH06_PACKET_SCHEMA,
  MH06_PRODUCTION_JOURNAL: () => MH06_PRODUCTION_JOURNAL,
  MH06_REFUSAL_CONTROLS: () => MH06_REFUSAL_CONTROLS,
  MH06_SCENARIOS: () => MH06_SCENARIOS,
  MH06_SCENARIO_IDS: () => MH06_SCENARIO_IDS,
  MODULE_PUBLIC_API_VERSION: () => MODULE_PUBLIC_API_VERSION,
  OBSERVATION_STATES: () => OBSERVATION_STATES,
  ORPHAN_LATENCY_MS: () => ORPHAN_LATENCY_MS,
  ORPHAN_RESULT_EXCERPT: () => ORPHAN_RESULT_EXCERPT,
  RECEIPT_CONTRACT_VERSION: () => RECEIPT_CONTRACT_VERSION,
  RECEIPT_DISPOSITIONS: () => RECEIPT_DISPOSITIONS,
  RECEIPT_EVENT_NAMES: () => RECEIPT_EVENT_NAMES,
  RECEIPT_OUTCOME_TYPES: () => RECEIPT_OUTCOME_TYPES,
  REMOTE_ORPHAN_EVENT: () => REMOTE_ORPHAN_EVENT,
  REMOTE_ORPHAN_SCHEMA: () => REMOTE_ORPHAN_SCHEMA,
  REMOTE_ORPHAN_SINK_RELPATH: () => REMOTE_ORPHAN_SINK_RELPATH,
  ROTATION_THRESHOLD_BYTES: () => ROTATION_THRESHOLD_BYTES,
  RUN_ID_RE: () => RUN_ID_RE,
  TASK_CELL_LIFECYCLE_EVENTS: () => TASK_CELL_LIFECYCLE_EVENTS,
  TASK_CELL_LIFECYCLE_EVENT_SCHEMA: () => TASK_CELL_LIFECYCLE_EVENT_SCHEMA,
  TASK_CELL_USAGE_SCHEMA: () => TASK_CELL_USAGE_SCHEMA,
  TOOL_CALL_TOOL_VALUES: () => TOOL_CALL_TOOL_VALUES,
  TRACE_PAYLOAD_SCHEMA: () => TRACE_PAYLOAD_SCHEMA,
  TRACE_V2_SIDECAR_MAX_BYTES: () => SIDECAR_MAX_BYTES2,
  acquireJournalAuthority: () => acquireJournalAuthority,
  acquireJournalLock: () => acquireJournalLock,
  analyzeReceiptRecords: () => analyzeReceiptRecords,
  analyzeRun: () => analyzeRun,
  appendEvent: () => appendEvent,
  appendReceipt: () => appendReceipt,
  appendSidecarPre: () => appendSidecarPre,
  appendTaskCellLifecycleEvent: () => appendTaskCellLifecycleEvent,
  archiveDir: () => archiveDir,
  archivePath: () => archivePath,
  assertSafeLaneId: () => assertSafeLaneId,
  assertSafeRunId: () => assertSafeRunId,
  buildDebugBundle: () => buildDebugBundle,
  buildOrphanedToolCall: () => buildOrphanedToolCall,
  buildToolCallFromPair: () => buildToolCallFromPair,
  buildToolCallFromPostOnly: () => buildToolCallFromPostOnly,
  canonicalJournalPath: () => canonicalJournalPath,
  checkpointsIdentical: () => checkpointsIdentical,
  collapseSpanTwins: () => collapseSpanTwins,
  compareCheckpointToJournal: () => compareCheckpointToJournal,
  compareRuns: () => compareRuns,
  consumeSidecarPre: () => consumeSidecarPre,
  decideRecommendation: () => decideRecommendation,
  defaultJournalIo: () => defaultJournalIo,
  emitReadbackDegradation: () => emitReadbackDegradation,
  emitRemoteOrphan: () => emitRemoteOrphan,
  emitTraceEvent: () => emitTraceEvent,
  evaluateReceiptJournalConformance: () => evaluateReceiptJournalConformance,
  filesystemEvidenceResolver: () => filesystemEvidenceResolver,
  genSpanId: () => genSpanId,
  highestSequenceRecord: () => highestSequenceRecord,
  importTaskCellUsageFromTrace: () => importTaskCellUsageFromTrace,
  inspectAnalysisArtifact: () => inspectAnalysisArtifact,
  isLlmCallEvent: () => isLlmCallEvent,
  isRunSinkDirty: () => isRunSinkDirty,
  isSafeLaneId: () => isSafeLaneId,
  isSafeRunId: () => isSafeRunId,
  isValidCheckpointShape: () => isValidCheckpointShape,
  isValidReceiptRecordShape: () => isValidReceiptRecordShape,
  isWorkerInvocation: () => isWorkerInvocation,
  journalIdentityDrift: () => journalIdentityDrift,
  journalLockPath: () => journalLockPath,
  laneFallbackPath: () => laneFallbackPath,
  listArchives: () => listArchives,
  liveLogPath: () => liveLogPath2,
  loadOrAnalyzeRun: () => loadOrAnalyzeRun,
  loadRunEvents: () => loadRunEvents,
  loadRunSinks: () => loadRunSinks,
  loadRunSinksThroughChain: () => loadRunSinksThroughChain,
  lockPath: () => lockPath,
  lockfileInode: () => lockfileInode,
  lockfileSize: () => lockfileSize,
  makeAnalysisTraceEvent: () => makeAnalysisTraceEvent,
  makeConfigResolutionEvent: () => makeConfigResolutionEvent,
  makeDegradationEvent: () => makeDegradationEvent,
  makeDispatchEvent: () => makeDispatchEvent,
  makeModelInspectionEvent: () => makeModelInspectionEvent,
  makeRecallDecisionEvent: () => makeRecallDecisionEvent,
  makeRecallEvent: () => makeRecallEvent,
  makeReceiptInput: () => makeReceiptInput,
  makeSecurityDecisionEvent: () => makeSecurityDecisionEvent,
  nextRotationIndex: () => nextRotationIndex,
  normalizeTokens: () => normalizeTokens,
  payloadSidecarPath: () => payloadSidecarPath,
  pruneUndefined: () => pruneUndefined,
  readAllEvents: () => readAllEvents,
  readArchive: () => readArchive,
  readCheckpoint: () => readCheckpoint,
  readCheckpointState: () => readCheckpointState,
  readTaskCellLifecycleEvents: () => readTaskCellLifecycleEvents,
  reconcileReceiptJournal: () => reconcileReceiptJournal,
  recordTaskCellUsage: () => recordTaskCellUsage,
  releaseJournalLock: () => releaseJournalLock,
  renderSinkAuditSection: () => renderSinkAuditSection,
  repairTornTail: () => repairTornTail,
  resolveComparisonTarget: () => resolveComparisonTarget,
  resolveJournalIdentity: () => resolveJournalIdentity,
  resolveLaneAttribution: () => resolveLaneAttribution,
  resolveTraceV2Fields: () => resolveTraceV2Fields,
  rotate: () => rotate,
  routeRecommendation: () => routeRecommendation,
  scanReceiptJournal: () => scanReceiptJournal,
  scrubTraceText: () => scrubTraceText,
  sealReceiptRecord: () => sealReceiptRecord,
  sidecarPath: () => sidecarPath,
  sinkAuditFrontmatterLines: () => sinkAuditFrontmatterLines,
  sinkAuditReflectionHint: () => sinkAuditReflectionHint,
  snapshotLiveLog: () => snapshotLiveLog,
  summarizeTaskCellTelemetry: () => summarizeTaskCellTelemetry,
  summaryPath: () => summaryPath,
  sweepOrphanedSidecar: () => sweepOrphanedSidecar,
  sweepOrphanedSidecarFull: () => sweepOrphanedSidecarFull,
  toolActionSignature: () => toolActionSignature,
  toolDenialSignature: () => toolDenialSignature,
  traceStringIsUnsafe: () => traceStringIsUnsafe,
  updateRecommendationStatus: () => updateRecommendationStatus,
  validateAnalysisTraceEvent: () => validateAnalysisTraceEvent,
  validateConfigResolutionEvent: () => validateConfigResolutionEvent,
  validateDegradationEvent: () => validateDegradationEvent,
  validateDispatchEvent: () => validateDispatchEvent,
  validateEventIds: () => validateEventIds,
  validateGuildTraceEvent: () => validateGuildTraceEvent,
  validateModelInspectionEvent: () => validateModelInspectionEvent,
  validateRecallDecisionEvent: () => validateRecallDecisionEvent,
  validateRecallEvent: () => validateRecallEvent,
  validateSecurityDecisionEvent: () => validateSecurityDecisionEvent,
  verifyReceiptRecord: () => verifyReceiptRecord,
  withRecommendationLock: () => withRecommendationLock,
  writePayloadSidecar: () => writePayloadSidecar,
  writeRunAnalysis: () => writeRunAnalysis,
  writeRunComparison: () => writeRunComparison
});
module.exports = __toCommonJS(index_exports);

// src/domains/telemetry/capture/receipt-journal.ts
var crypto5 = __toESM(require("node:crypto"));

// src/domains/telemetry/capture/receipt-journal-authority.ts
var fs13 = __toESM(require("node:fs"));
var path17 = __toESM(require("node:path"));

// src/domains/state/storage/atomic-write.ts
var fs2 = __toESM(require("fs"));
var path2 = __toESM(require("path"));
var crypto = __toESM(require("crypto"));

// src/domains/state/storage/plugin-install-guard.ts
var fs = __toESM(require("node:fs"));
var path = __toESM(require("node:path"));

// src/domains/state/io/env.ts
function processEnv() {
  return process.env;
}
function envVar(name) {
  return process.env[name];
}

// src/domains/state/storage/plugin-install-guard.ts
function assertNotUnderPluginInstall(absPath, pluginInstallRoot) {
  const root = pluginInstallRoot ?? envVar("GUILD_PLUGIN_ROOT") ?? envVar("CLAUDE_PLUGIN_ROOT") ?? envVar("CODEX_PLUGIN_ROOT");
  if (!root) return;
  const resolvedRoot = path.resolve(root);
  const rel3 = path.relative(resolvedRoot, path.resolve(absPath));
  if (rel3 === "" || !rel3.startsWith("..") && !path.isAbsolute(rel3)) {
    const underOwnDotGuild = rel3 === ".guild" || rel3.startsWith(`.guild${path.sep}`);
    if (underOwnDotGuild && fs.existsSync(path.join(resolvedRoot, ".git"))) return;
    throw new Error(`project-created Guild artifact would be written under plugin install dir: ${absPath}`);
  }
}

// src/domains/state/storage/atomic-write.ts
function atomicWrite(targetPath, content, pluginInstallRoot) {
  writeThroughTemp(targetPath, content, false, pluginInstallRoot);
}
function writeThroughTemp(targetPath, content, durable, pluginInstallRoot) {
  assertNotUnderPluginInstall(targetPath, pluginInstallRoot);
  const dir = path2.dirname(targetPath);
  fs2.mkdirSync(dir, { recursive: true });
  const unique = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const tmpPath = path2.join(dir, `.${path2.basename(targetPath)}.tmp-${unique}`);
  if (durable) {
    const fd = fs2.openSync(tmpPath, "w");
    try {
      fs2.writeFileSync(fd, content, "utf8");
      fs2.fsyncSync(fd);
    } finally {
      fs2.closeSync(fd);
    }
  } else {
    fs2.writeFileSync(tmpPath, content, "utf8");
  }
  try {
    fs2.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs2.unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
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
    ["hooks/lib/compatibility-skill-guard.ts", ["distribution/capability/compatibility-loader"]],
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
var path4 = __toESM(require("node:path"));

// src/domains/kernel/bootstrap/plugin-root.ts
var fs3 = __toESM(require("node:fs"));
var path3 = __toESM(require("node:path"));
var PLUGIN_ROOT_MARKER = path3.join("runtime", "guild-mcp.js");
function findPluginRoot(fromDir) {
  let dir = path3.resolve(fromDir);
  for (; ; ) {
    if (fs3.existsSync(path3.join(dir, PLUGIN_ROOT_MARKER))) return dir;
    const parent = path3.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// src/domains/kernel/yaml/yaml-loader.ts
function pluginLocalScriptsRoots() {
  const own3 = findPluginRoot(__dirname);
  return [
    // The package this code shipped in, whatever the bundle depth (runtime/scripts).
    ...own3 === null ? [] : [path4.join(own3, "scripts")],
    // The bundled agent-team hook layout (hooks/agent-team/dist) sits three
    // levels under plugin/.
    path4.resolve(__dirname, "..", "..", "..", "scripts"),
    // Bundled hook layout (hooks/dist) and src/adapters both sit two levels under.
    path4.resolve(__dirname, "..", "..", "scripts"),
    // Source TS layout (src/domains/kernel/yaml) and src/adapters/model-discovery.
    path4.resolve(__dirname, "..", "..", "..", "..", "scripts")
  ];
}
function tryScriptsRoot(scriptsRoot) {
  try {
    const requireFrom = (0, import_node_module.createRequire)(path4.join(scriptsRoot, "package.json"));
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
  const cwdRoot = path4.resolve(process.cwd(), "scripts");
  tried.push(cwdRoot);
  const api = tryScriptsRoot(cwdRoot);
  if (api) return api;
  throw new Error(
    `Guild needs the js-yaml package and could not resolve it. Fix: npm install --prefix <plugin-root>/scripts (roots tried: ${tried.join(", ")})`
  );
}

// src/domains/kernel/containment/path-containment.ts
var fs4 = __toESM(require("node:fs"));
var path5 = __toESM(require("node:path"));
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
  return rel3 === ".." || rel3.startsWith(`..${path5.sep}`) || path5.isAbsolute(rel3);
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
function checkContained(root, target, options = {}) {
  const policy = options.policy ?? "resolve";
  let realRoot2;
  try {
    realRoot2 = fs4.realpathSync(path5.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  if (hasParentSegment(target)) {
    return refuse(
      "parent-traversal",
      `refusing a path spelled with a ".." segment (${target}) \u2014 parent traversal cannot be resolved before symlinks`
    );
  }
  const abs = path5.isAbsolute(target) ? path5.resolve(target) : path5.resolve(realRoot2, target);
  let probe = abs;
  let probeStat = null;
  for (; ; ) {
    probeStat = lstatOrNull(probe);
    if (probeStat !== null) break;
    const parent = path5.dirname(probe);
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
  const rel3 = path5.relative(realRoot2, realProbe);
  if (rel3 !== "" && escapes(rel3)) {
    return refuse("outside-root", `${abs} resolves outside the project root (${realProbe})`);
  }
  if (policy === "physical") {
    const parsed = path5.parse(abs);
    let walk = parsed.root;
    for (const seg of abs.slice(parsed.root.length).split(path5.sep)) {
      if (seg === "" || seg === ".") continue;
      walk = path5.join(walk, seg);
      const st = lstatOrNull(walk);
      if (st === null || !st.isSymbolicLink()) continue;
      let segReal;
      try {
        segReal = fs4.realpathSync(walk);
      } catch {
        return refuse("dangling-symlink", `${walk} is a symlink that does not resolve`);
      }
      const segRel = path5.relative(realRoot2, segReal);
      const strictlyInside = segRel !== "" && !escapes(segRel);
      if (strictlyInside) {
        return refuse("physical-symlink", `refusing \u2014 symlinked path segment: ${walk}`);
      }
    }
  }
  const tail = path5.relative(probe, abs);
  const realPath = tail === "" ? realProbe : path5.join(realProbe, tail);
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
    canonRoot = fs4.realpathSync(path5.resolve(root));
  } catch {
    return refuse("root-unresolvable", `project root ${root} does not resolve`);
  }
  const abs = path5.isAbsolute(target) ? path5.resolve(target) : path5.resolve(canonRoot, target);
  const dir = path5.dirname(abs);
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

// src/domains/kernel/ids/safe-ids.ts
var RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
var LANE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
function isSafeRunId(id2) {
  return RUN_ID_RE.test(id2) && id2 !== "." && id2 !== "..";
}
function isSafeLaneId(id2) {
  return LANE_ID_RE.test(id2) && id2 !== "." && id2 !== "..";
}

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

// src/domains/state/storage/frontmatter.ts
var loadedYaml = null;
function yamlApi() {
  if (loadedYaml === null) loadedYaml = loadYamlApi();
  return loadedYaml;
}
function parseYaml(text, opts = {}) {
  try {
    const yaml2 = yamlApi();
    const value = yaml2.load(text, { schema: opts.schema ?? yaml2.JSON_SCHEMA });
    return value === void 0 ? null : value;
  } catch {
    return null;
  }
}

// src/domains/state/storage/storage-indexes.ts
var fs5 = __toESM(require("node:fs"));
var path9 = __toESM(require("node:path"));

// src/domains/state/storage/storage-policy.ts
var path6 = __toESM(require("node:path"));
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
  const rel3 = path6.relative(path6.resolve(guildDir), path6.resolve(abs));
  return rel3 === "" || !rel3.startsWith("..") && !path6.isAbsolute(rel3);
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
  sources: path6.join("knowledge", "sources"),
  initiatives: "initiatives",
  /** KTD16 freeze. */
  runs: "runs",
  artifacts: "artifacts"
});

// src/domains/state/storage/storage-root-cache.ts
var path7 = __toESM(require("node:path"));
function guildRootCacheBase(roots, rootId) {
  return path7.join(roots.cache, "roots", rootId);
}

// src/domains/state/storage/storage-roots.ts
var crypto2 = __toESM(require("node:crypto"));
var os = __toESM(require("node:os"));
var path8 = __toESM(require("node:path"));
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
    return local ? path8.join(local, "Guild", "state") : path8.join(home, "AppData", "Local", "Guild", "state");
  }
  if (platform === "darwin") {
    return path8.join(home, "Library", "Application Support", "Guild", "state");
  }
  const xdg = env.XDG_STATE_HOME;
  return xdg ? path8.join(xdg, GUILD_NAMESPACE) : path8.join(home, ".local", "state", GUILD_NAMESPACE);
}
function platformCacheRoot(platform, env, home) {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    return local ? path8.join(local, "Guild", "cache") : path8.join(home, "AppData", "Local", "Guild", "cache");
  }
  if (platform === "darwin") {
    return path8.join(home, "Library", "Caches", "Guild");
  }
  const xdg = env.XDG_CACHE_HOME;
  return xdg ? path8.join(xdg, GUILD_NAMESPACE) : path8.join(home, ".cache", GUILD_NAMESPACE);
}
function guildRootId(activeRoot) {
  const abs = path8.resolve(activeRoot);
  const digest = crypto2.createHash("sha256").update(abs).digest("hex").slice(0, 12);
  const base = path8.basename(abs).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "root";
  return `${base}-${digest}`;
}
var GUILD_DIR_NAME = ".guild";
function durableGuildDir(activeRoot) {
  return path8.join(activeRoot, ".guild");
}
function resolveStorageRoots(opts) {
  const env = opts.env ?? processEnv();
  const platform = opts.platform ?? process.platform;
  const home = opts.homedir ?? os.homedir();
  const tmp = opts.tmpdir ?? os.tmpdir();
  const activeRoot = path8.resolve(opts.activeRoot);
  const override = (key) => {
    const raw = env[OVERRIDE_KEYS[key]];
    return raw && raw.trim() ? path8.resolve(raw.trim()) : null;
  };
  const state = override("state") ?? platformStateRoot(platform, env, home);
  const cache = override("cache") ?? platformCacheRoot(platform, env, home);
  return {
    durable: durableGuildDir(activeRoot),
    state,
    cache,
    worktrees: override("worktrees") ?? path8.join(cache, "worktrees"),
    temp: override("temp") ?? path8.join(tmp, GUILD_NAMESPACE)
  };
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
  let realRoot2;
  try {
    real = fs6.realpathSync(abs);
    realRoot2 = fs6.realpathSync(root);
  } catch {
    return null;
  }
  const rel3 = path10.relative(realRoot2, real);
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
var crypto3 = __toESM(require("node:crypto"));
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
    const scalar2 = /* @__PURE__ */ new Set(["schema_version", "generated_by", "generated_at", "updated_at"]);
    return Object.entries(doc).every(
      ([k, v]) => scalar2.has(k) || Array.isArray(v) && v.length === 0 || v !== null && typeof v === "object" && Object.keys(v).length === 0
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
    const result2 = provider ? provider.rebuild(ctx.root) : { written: [], legacy: [] };
    for (const abs of sentinels) fs8.rmSync(abs, { force: true });
    return {
      status: "completed",
      detail: `indexed ${result2.written.length} run(s), ${result2.legacy.length} record-less run(s) classed legacy, removed ${sentinels.length} sentinel(s); run files not rewritten`,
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
  return crypto3.createHash("sha256").update(text).digest("hex");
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
  const scalar2 = raw !== void 0 ? raw !== "" : isPlainScalar(parsed) && String(parsed) !== "";
  if (!scalar2) return false;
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
  const hash2 = rawValue.search(/[ \t]#/);
  if (hash2 >= 0) return { value: rawValue.slice(0, hash2).trim(), comment: rawValue.slice(hash2 + 1).trim() };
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
      const runDir2 = path13.join(runsDir, name);
      if (!isContainedRealDir(runDir2, ctx.guildDir)) continue;
      const receipt = path13.join(runDir2, "receipt.json");
      if (lstatSafe(receipt)) continue;
      const runYaml = readIfFile2(path13.join(runDir2, "run.yaml"));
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
    for (const relPath2 of DERIVED_REGISTRIES) {
      const abs = path13.join(ctx.guildDir, relPath2);
      if (!lstatSafe(abs)) continue;
      if (classifyPath(relPath2) !== "derived") continue;
      if (!ctx.dryRun) fs9.rmSync(abs, { force: true });
      changed.push(rel2(ctx, abs));
    }
    for (const relPath2 of AUTHORED_REGISTRIES) {
      const abs = path13.join(ctx.guildDir, relPath2);
      const text = readIfFile2(abs);
      if (text === null) continue;
      const target = path13.join(ctx.guildDir, "artifacts", "legacy", relPath2.replace("/", "-"));
      if (lstatSafe(target)) {
        if (readIfFile2(target) !== text) {
          return {
            status: "blocked_confirm",
            detail: `${GUILD_DIR_NAME}/${relPath2} differs from its preserved copy ${rel2(ctx, target)}`,
            paths: [rel2(ctx, abs), rel2(ctx, target)],
            question: `registry-yaml-retire found ${GUILD_DIR_NAME}/${relPath2} and a different preserved copy at ${rel2(ctx, target)}. Keep which one?`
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
        const relPath2 = path13.relative(t.abs, abs).split(path13.sep).join("-");
        const to = path13.join(ctx.guildDir, "artifacts", "legacy", `${t.name}-${relPath2}`);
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

// src/domains/state/storage/stable-lock.ts
var crypto4 = __toESM(require("node:crypto"));
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");

// src/domains/state/io/process-liveness.ts
var import_node_child_process = require("node:child_process");
var fs10 = __toESM(require("node:fs"));
var os2 = __toESM(require("node:os"));
var START_TIME_TOLERANCE_MS = 2e3;
function currentHost() {
  return os2.hostname();
}
var PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1e3);
function currentProcessStartedAt() {
  return PROCESS_STARTED_AT;
}
var linuxBootTimeMs;
function linuxBootTime() {
  if (linuxBootTimeMs !== void 0) return linuxBootTimeMs;
  try {
    const m = /^btime\s+(\d+)\s*$/m.exec(fs10.readFileSync("/proc/stat", "utf8"));
    linuxBootTimeMs = m ? Number(m[1]) * 1e3 : null;
  } catch {
    linuxBootTimeMs = null;
  }
  return linuxBootTimeMs;
}
var linuxStartProvider = {
  platform: "linux",
  probe(pid) {
    let stat;
    try {
      stat = fs10.readFileSync(`/proc/${pid}/stat`, "utf8");
    } catch {
      return null;
    }
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    if (fields[0] === "Z" || fields[0] === "X") return { zombie: true };
    const ticks = Number(fields[19]);
    const boot = linuxBootTime();
    if (!Number.isFinite(ticks) || boot === null) return null;
    return { started_at: boot + Math.round(ticks / 100 * 1e3) };
  }
};
var psStartProvider = {
  platform: "darwin",
  probe(pid) {
    const r = (0, import_node_child_process.spawnSync)("ps", ["-o", "stat=,lstart=", "-p", String(pid)], {
      encoding: "utf8",
      timeout: 2e3,
      env: { ...process.env, LC_ALL: "C", LANG: "C" }
    });
    if (r.status !== 0 || typeof r.stdout !== "string") return null;
    const text = r.stdout.trim().replace(/\s+/g, " ");
    if (text === "") return null;
    const space = text.indexOf(" ");
    if (space < 0) return null;
    if (text.startsWith("Z")) return { zombie: true };
    const ms = Date.parse(text.slice(space + 1));
    return Number.isFinite(ms) ? { started_at: ms } : null;
  }
};
var windowsStartProvider = {
  platform: "win32",
  probe(pid) {
    const r = (0, import_node_child_process.spawnSync)(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`
      ],
      { encoding: "utf8", timeout: 5e3, windowsHide: true }
    );
    if (r.status !== 0 || typeof r.stdout !== "string") return null;
    const ms = Date.parse(r.stdout.trim());
    return Number.isFinite(ms) ? { started_at: ms } : null;
  }
};
var unknownStartProvider = {
  platform: "other",
  probe: () => null
};
function startProviderFor(platform = process.platform) {
  if (platform === "linux") return linuxStartProvider;
  if (platform === "win32") return windowsStartProvider;
  if (platform === "darwin" || platform === "freebsd" || platform === "openbsd" || platform === "sunos" || platform === "aix") {
    return psStartProvider;
  }
  return unknownStartProvider;
}
function processExists(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = err.code;
    if (code === "ESRCH") return false;
    if (code === "EPERM") return true;
    return null;
  }
}
function holderLiveness(holder, opts = {}) {
  if (!Number.isInteger(holder.pid) || holder.pid <= 0) return "unknown";
  if (typeof holder.host !== "string" || holder.host !== (opts.host ?? currentHost())) return "unknown";
  const exists = processExists(holder.pid);
  if (exists === false) return "dead";
  if (exists === null) return "unknown";
  const probe = (opts.provider ?? startProviderFor()).probe(holder.pid);
  if (probe === null || !Number.isFinite(holder.acquired_at)) return "unknown";
  if ("zombie" in probe) return "dead";
  return probe.started_at > holder.acquired_at + START_TIME_TOLERANCE_MS ? "dead" : "alive";
}

// src/domains/state/storage/stable-lock.ts
function stableLockPath(runDir2) {
  return (0, import_node_path.join)(runDir2, "logs", ".lock");
}
function exclusionSentinelPath(runDir2) {
  return (0, import_node_path.join)(runDir2, "logs", ".lock.exclusion");
}
function breakFilePath(exclusionPath) {
  return `${exclusionPath}.break`;
}
function clearLockCommand(exclusionPath) {
  return `guild run-lock clear ${JSON.stringify(exclusionPath)}`;
}
function initStableLockfile(runDir2) {
  const path31 = stableLockPath(runDir2);
  (0, import_node_fs.mkdirSync)((0, import_node_path.dirname)(path31), { recursive: true });
  if ((0, import_node_fs.existsSync)(path31)) return;
  try {
    (0, import_node_fs.closeSync)((0, import_node_fs.openSync)(path31, "wx"));
  } catch (err) {
    if (err?.code !== "EEXIST") throw err;
  }
}
var LOCK_HOLDER_SCHEMA = "guild.lock_holder.v1";
function newHolder() {
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: process.pid,
    host: currentHost(),
    started_at: currentProcessStartedAt(),
    acquired_at: Date.now(),
    token: crypto4.randomBytes(12).toString("hex")
  };
}
function parseLockHolder(text) {
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v;
  if (o["schema_version"] !== LOCK_HOLDER_SCHEMA) return null;
  if (!Number.isInteger(o["pid"]) || o["pid"] <= 0) return null;
  if (typeof o["host"] !== "string" || o["host"] === "") return null;
  if (!Number.isFinite(o["started_at"]) || !Number.isFinite(o["acquired_at"])) return null;
  if (typeof o["token"] !== "string" || !/^[a-f0-9]{8,64}$/.test(o["token"])) return null;
  return {
    schema_version: LOCK_HOLDER_SCHEMA,
    pid: o["pid"],
    host: o["host"],
    started_at: o["started_at"],
    acquired_at: o["acquired_at"],
    token: o["token"]
  };
}
function readLockHolder(path31) {
  let text;
  try {
    text = (0, import_node_fs.readFileSync)(path31, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return { state: "absent" };
    throw err;
  }
  const holder = parseLockHolder(text);
  return holder ? { state: "held", holder } : { state: "no-identity", text };
}
var REPORTED_LOCK_REASONS = Object.freeze([
  "unknown-holder",
  "other-host",
  "no-identity",
  "stuck-breaker"
]);
var StableLockTimeoutError = class extends Error {
  constructor(path31, timeoutMs, reason, holder, clearCommand) {
    super(
      `v1.4-lock: timed out waiting for ${path31} (${timeoutMs}ms): ${describeReason(reason, holder)}` + (clearCommand ? ` Reported, not cleared automatically. Once no process holds it, run: ${clearCommand}` : "")
    );
    this.path = path31;
    this.timeoutMs = timeoutMs;
    this.reason = reason;
    this.holder = holder;
    this.clearCommand = clearCommand;
    this.name = "StableLockTimeoutError";
  }
  path;
  timeoutMs;
  reason;
  holder;
  clearCommand;
  code = "stable-lock-timeout";
};
function describeReason(reason, holder) {
  const who = holder ? `pid ${holder.pid} on ${holder.host}` : "an unidentified holder";
  switch (reason) {
    case "live-holder":
      return `held by live ${who}.`;
    case "unknown-holder":
      return `held by ${who} whose liveness cannot be determined.`;
    case "other-host":
      return `held by ${who}, another host.`;
    case "no-identity":
      return "the exclusion file carries no holder identity.";
    case "live-breaker":
      return `a dead holder is being cleared by live ${who}.`;
    case "stuck-breaker":
      return `a break file was left by ${who}, which is not alive.`;
  }
}
var DEFAULT_BACKOFF_MS = [2, 5, 10, 25, 50, 100, 200];
var DEFAULT_TIMEOUT_MS = 5e3;
var ALIVE_CACHE_MS = 1e3;
var LINK_UNSUPPORTED = /* @__PURE__ */ new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV", "EMLINK"]);
function createWithIdentity(path31, holder, faults) {
  (0, import_node_fs.mkdirSync)((0, import_node_path.dirname)(path31), { recursive: true });
  const body = JSON.stringify(holder) + "\n";
  const tmp = `${path31}.${holder.pid}.${holder.token}.tmp`;
  const fd = (0, import_node_fs.openSync)(tmp, "wx", 384);
  try {
    (0, import_node_fs.writeSync)(fd, body);
  } finally {
    (0, import_node_fs.closeSync)(fd);
  }
  try {
    (faults?.link ?? import_node_fs.linkSync)(tmp, path31);
    return true;
  } catch (err) {
    const code = err.code ?? "";
    if (code === "EEXIST") return false;
    if (!LINK_UNSUPPORTED.has(code)) throw err;
  } finally {
    try {
      (0, import_node_fs.unlinkSync)(tmp);
    } catch {
    }
  }
  let fd2;
  try {
    fd2 = (0, import_node_fs.openSync)(path31, "wx", 384);
  } catch (err) {
    if (err.code === "EEXIST") return false;
    throw err;
  }
  try {
    (0, import_node_fs.writeSync)(fd2, body);
  } finally {
    (0, import_node_fs.closeSync)(fd2);
  }
  return true;
}
function removeIfToken(path31, token) {
  const read = readLockHolder(path31);
  if (read.state !== "held" || read.holder.token !== token) return false;
  try {
    (0, import_node_fs.unlinkSync)(path31);
    return true;
  } catch {
    return false;
  }
}
function releaseExclusion(handle) {
  try {
    return removeIfToken(handle.path, handle.holder.token);
  } catch {
    return false;
  }
}
function judge(state, holder) {
  if (holder.host !== currentHost()) return "unknown";
  const seen = state.aliveSeen.get(holder.token);
  if (seen !== void 0 && Date.now() - seen < ALIVE_CACHE_MS && holderPidExists(holder.pid)) return "alive";
  const verdict = state.liveness(holder);
  if (verdict === "alive") state.aliveSeen.set(holder.token, Date.now());
  else state.aliveSeen.delete(holder.token);
  return verdict;
}
function holderPidExists(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
function unknownReason(holder) {
  return holder.host === currentHost() ? "unknown-holder" : "other-host";
}
function breakDeadHolder(path31, dead, state) {
  const breakPath = breakFilePath(path31);
  const me = newHolder();
  if (!createWithIdentity(breakPath, me, state.faults)) {
    const b = readLockHolder(breakPath);
    if (b.state === "absent") return { kind: "retry" };
    if (b.state === "no-identity") return { kind: "wait", reason: "stuck-breaker", holder: null };
    return judge(state, b.holder) === "alive" ? { kind: "wait", reason: "live-breaker", holder: b.holder } : { kind: "wait", reason: "stuck-breaker", holder: b.holder };
  }
  try {
    state.faults?.whileBreakHeld?.();
    const again = readLockHolder(path31);
    if (again.state === "held" && again.holder.token === dead.token) {
      try {
        (0, import_node_fs.unlinkSync)(path31);
      } catch (err) {
        if (err.code !== "ENOENT") throw err;
      }
    }
  } finally {
    removeIfToken(breakPath, me.token);
  }
  return { kind: "retry" };
}
function attemptOnce(path31, state) {
  const me = newHolder();
  if (createWithIdentity(path31, me, state.faults)) return { kind: "held", handle: { path: path31, holder: me } };
  const read = readLockHolder(path31);
  if (read.state === "absent") return { kind: "retry" };
  if (read.state === "no-identity") return { kind: "wait", reason: "no-identity", holder: null };
  const verdict = judge(state, read.holder);
  if (verdict === "alive") return { kind: "wait", reason: "live-holder", holder: read.holder };
  if (verdict === "unknown") return { kind: "wait", reason: unknownReason(read.holder), holder: read.holder };
  state.faults?.afterDeadHolderSeen?.(read.holder);
  return breakDeadHolder(path31, read.holder, state);
}
var MAX_IMMEDIATE_RETRIES = 64;
function plan(opts) {
  return {
    state: { liveness: opts.liveness ?? ((h) => holderLiveness(h)), faults: opts.faults, aliveSeen: /* @__PURE__ */ new Map() },
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    backoff: opts.backoffMs ?? DEFAULT_BACKOFF_MS
  };
}
function timeoutError(path31, timeoutMs, last) {
  const reported = REPORTED_LOCK_REASONS.includes(last.reason);
  return new StableLockTimeoutError(path31, timeoutMs, last.reason, last.holder, reported ? clearLockCommand(path31) : null);
}
var SLEEP_CELL = new Int32Array(new SharedArrayBuffer(4));
function sleepSyncMs(ms) {
  Atomics.wait(SLEEP_CELL, 0, 0, ms);
}
function acquireExclusion(path31, opts = {}) {
  const { state, timeoutMs, backoff } = plan(opts);
  const start = Date.now();
  let attempt = 0;
  let retries = 0;
  for (; ; ) {
    const r = attemptOnce(path31, state);
    if (r.kind === "held") return r.handle;
    if (r.kind === "retry" && ++retries <= MAX_IMMEDIATE_RETRIES) continue;
    const last = r.kind === "wait" ? r : { kind: "wait", reason: "live-holder", holder: null };
    if (Date.now() - start >= timeoutMs) throw timeoutError(path31, timeoutMs, last);
    sleepSyncMs(backoff[Math.min(attempt, backoff.length - 1)]);
    attempt += 1;
    retries = 0;
  }
}
var HELD_SYNC = /* @__PURE__ */ new Map();
function holdsExclusionSync(path31) {
  return (HELD_SYNC.get(path31) ?? 0) > 0;
}
function withExclusion(path31, fn, opts = {}) {
  const depth = HELD_SYNC.get(path31) ?? 0;
  if (depth > 0) {
    HELD_SYNC.set(path31, depth + 1);
    try {
      return fn();
    } finally {
      HELD_SYNC.set(path31, depth);
    }
  }
  const handle = acquireExclusion(path31, opts);
  HELD_SYNC.set(path31, 1);
  try {
    return fn();
  } finally {
    HELD_SYNC.delete(path31);
    releaseExclusion(handle);
  }
}
function withStableLock(runDir2, fn, opts = {}) {
  initStableLockfile(runDir2);
  return withExclusion(exclusionSentinelPath(runDir2), fn, opts);
}

// src/domains/state/storage/run-write-guard.ts
var fs11 = __toESM(require("node:fs"));
var path14 = __toESM(require("node:path"));
var RUN_CLOSE_RECORD_FILE = "provenance.json";
var WRITES_ALLOWED_AFTER_CLOSE = sealSet([
  "run.yaml",
  "logs/v1.4-events.jsonl",
  "binding.json",
  "disposition.json",
  "logs/.lock",
  "logs/.lock.exclusion",
  "logs/.lock.exclusion.break"
], "WRITES_ALLOWED_AFTER_CLOSE");
var RunClosedError = class extends Error {
  constructor(run_id) {
    super(`run_closed: ${run_id} has a close record; no write performed`);
    this.run_id = run_id;
    this.name = "RunClosedError";
  }
  run_id;
  diagnostic = "run_closed";
};
var RUN_TARGET = /^(.*[\\/]\.guild[\\/]runs[\\/](run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}))(?:[\\/](.*))?$/;
var CLOSE_WRITES = /* @__PURE__ */ new Map();
function closeMayWrite(runDir2, rel3) {
  return (CLOSE_WRITES.get(path14.resolve(runDir2)) ?? 0) > 0 && (rel3 === RUN_CLOSE_RECORD_FILE || WRITES_ALLOWED_AFTER_CLOSE.has(rel3));
}
function runOfTarget(target) {
  const m = RUN_TARGET.exec(path14.resolve(target));
  if (m === null) return null;
  return { run_dir: m[1], run_id: m[2], rel: (m[3] ?? "").split(path14.sep).join("/") };
}
function guardRunWrite(target, change) {
  const run = runOfTarget(target);
  if (run === null || !fs11.existsSync(run.run_dir)) return change();
  const check = () => {
    if (!closeMayWrite(run.run_dir, run.rel) && fs11.existsSync(path14.join(run.run_dir, RUN_CLOSE_RECORD_FILE))) {
      throw new RunClosedError(run.run_id);
    }
    return change();
  };
  if (holdsExclusionSync(exclusionSentinelPath(run.run_dir))) return check();
  return withStableLock(run.run_dir, check);
}

// src/domains/state/storage/run-locator.ts
var fs12 = __toESM(require("node:fs"));
var path15 = __toESM(require("node:path"));
var RUN_ARCHIVE_DIR = "_archive";
var RUN_ID = /^run-[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;
function runsRootDir(root) {
  return path15.join(durableGuildDir(root), "runs");
}
function runArchiveDir(root) {
  return path15.join(runsRootDir(root), RUN_ARCHIVE_DIR);
}
function isRunDir(dir) {
  try {
    const st = fs12.lstatSync(dir);
    return st.isDirectory() && !st.isSymbolicLink();
  } catch {
    return false;
  }
}
function locateRunDir(root, runId) {
  if (!RUN_ID.test(runId)) return null;
  const live = path15.join(runsRootDir(root), runId);
  if (isRunDir(live)) return { run_id: runId, dir: live, location: "live" };
  const archived = path15.join(runArchiveDir(root), runId);
  if (isRunDir(archived)) return { run_id: runId, dir: archived, location: "archived" };
  return null;
}
function listIn(dir, location) {
  let entries;
  try {
    entries = fs12.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.filter((e) => e.isDirectory() && RUN_ID.test(e.name)).map((e) => ({ run_id: e.name, dir: path15.join(dir, e.name), location }));
}
function listRunDirs(root) {
  const live = listIn(runsRootDir(root), "live");
  const seen = new Set(live.map((r) => r.run_id));
  const archived = listIn(runArchiveDir(root), "archived").filter((r) => !seen.has(r.run_id));
  return [...live, ...archived].sort((a, b) => a.run_id < b.run_id ? -1 : a.run_id > b.run_id ? 1 : 0);
}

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
var path16 = __toESM(require("node:path"));
var RUN_KIND_V2_MANIFEST_RELPATH = path16.join("lineage", "logical-run.json");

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

// src/domains/telemetry/capture/receipt-journal-authority.ts
var UNPINNED_FD = -1;
var JournalAuthorityDetachedError = class extends Error {
  failure;
  constructor(failure) {
    super(failure.message);
    this.name = "JournalAuthorityDetachedError";
    this.failure = failure;
  }
};
var ACTIVE_LOCK_PUBLICATION = null;
function openLockPublication(lockPath2) {
  const frame = { lockPath: lockPath2, outer: ACTIVE_LOCK_PUBLICATION, grant: null, open: true };
  ACTIVE_LOCK_PUBLICATION = frame;
  return frame;
}
function closeLockPublication(frame) {
  frame.open = false;
  ACTIVE_LOCK_PUBLICATION = frame.outer;
  const grant = frame.grant;
  frame.grant = null;
  return grant;
}
function publishLockGrant(grant) {
  const frame = ACTIVE_LOCK_PUBLICATION;
  if (frame === null || !frame.open || frame.lockPath !== grant.path) return grant;
  const earlier = frame.grant;
  if (earlier !== null && earlier.fd !== null && earlier.fd !== grant.fd) closeQuietly(earlier.fd);
  frame.grant = grant;
  return grant;
}
function writeAllSync(fd, text) {
  const buf = Buffer.from(text, "utf8");
  let written = 0;
  while (written < buf.length) {
    written += fs13.writeSync(fd, buf, written, buf.length - written);
  }
}
function readAllSync(fd) {
  const size = fs13.fstatSync(fd).size;
  if (size === 0) return "";
  const buf = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const n = fs13.readSync(fd, buf, read, size - read, read);
    if (n <= 0) break;
    read += n;
  }
  return buf.subarray(0, read).toString("utf8");
}
var defaultJournalIo = {
  appendLine(journalPath, text, bound) {
    bound?.guard?.("immediately before the append syscall");
    if (bound && bound.writable && bound.fd >= 0) {
      writeAllSync(bound.fd, text);
      fs13.fsyncSync(bound.fd);
      return;
    }
    fs13.mkdirSync(path17.dirname(journalPath), { recursive: true });
    const fd = fs13.openSync(journalPath, "a");
    try {
      fs13.writeSync(fd, text, null, "utf8");
      fs13.fsyncSync(fd);
    } finally {
      fs13.closeSync(fd);
    }
  },
  readAll(journalPath, bound) {
    if (bound && bound.fd >= 0) {
      try {
        return readAllSync(bound.fd);
      } catch {
        return null;
      }
    }
    try {
      return fs13.readFileSync(journalPath, "utf8");
    } catch {
      return null;
    }
  },
  writeCheckpoint(checkpointPath, content, bound) {
    bound?.guard?.("immediately before the checkpoint replacement");
    atomicWrite(checkpointPath, content);
  },
  truncate(journalPath, size, bound) {
    bound?.guard?.("immediately before the truncation syscall");
    if (bound && bound.writable && bound.fd >= 0) {
      fs13.ftruncateSync(bound.fd, size);
      return;
    }
    fs13.truncateSync(journalPath, size);
  },
  // `mkdir` is the portable atomic test-and-set: it either creates the
  // directory or fails EEXIST, with no window in between. `open(O_CREAT|O_EXCL)`
  // has the same guarantee locally but is famously unreliable over NFS, and
  // Guild journals can live on a shared volume.
  acquireLock(lockPath2) {
    fs13.mkdirSync(path17.dirname(lockPath2), { recursive: true });
    try {
      fs13.mkdirSync(lockPath2);
    } catch (err) {
      if (err.code === "EEXIST") return false;
      throw err;
    }
    let fd = null;
    try {
      fd = fs13.openSync(lockPath2, "r");
    } catch {
      fd = null;
    }
    const stat = fd !== null ? fstatOrNull(fd) : lstatOrNull2(lockPath2);
    if (stat === null || !stat.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      throw new Error(
        `journal lock at ${lockPath2} could not be identified immediately after it was created \u2014 refusing to hold an exclusion this writer cannot name`
      );
    }
    return publishLockGrant({ path: lockPath2, device: stat.dev, inode: stat.ino, fd });
  },
  releaseLock(lockPath2) {
    try {
      fs13.rmdirSync(lockPath2);
    } catch {
    }
  }
};
var CANONICAL_PATH_MAX_LINK_HOPS = 32;
function realpathOrNull(target) {
  try {
    return (fs13.realpathSync.native ?? fs13.realpathSync)(target);
  } catch {
    return null;
  }
}
function readlinkOrNull(target) {
  try {
    return fs13.readlinkSync(target);
  } catch {
    return null;
  }
}
function canonicalJournalPath(journalPath) {
  let current = path17.resolve(journalPath);
  for (let hop = 0; hop < CANONICAL_PATH_MAX_LINK_HOPS; hop += 1) {
    const real = realpathOrNull(current);
    if (real !== null) return real;
    const link = readlinkOrNull(current);
    if (link !== null) {
      const next = path17.resolve(path17.dirname(current), link);
      if (next === current) return current;
      current = next;
      continue;
    }
    const parent = path17.dirname(current);
    if (parent === current) return current;
    return path17.join(canonicalJournalPath(parent), path17.basename(current));
  }
  return current;
}
var JournalIdentityError = class extends Error {
  code;
  constructor(failure) {
    super(failure.message);
    this.name = "JournalIdentityError";
    this.code = failure.code;
  }
};
function lstatOrNull2(target) {
  try {
    return fs13.lstatSync(target);
  } catch {
    return null;
  }
}
function resolveJournalIdentity(journalPath) {
  const refuse2 = (code, message) => ({
    ok: false,
    identity: null,
    failure: { code, message }
  });
  const canonical = canonicalJournalPath(journalPath);
  if (canonicalJournalPath(canonical) !== canonical) {
    return refuse2(
      "journal_identity_unstable",
      `journal path "${journalPath}" canonicalizes to "${canonical}", which itself resolves further \u2014 the name is moving and cannot be bound to a lock`
    );
  }
  const stat = lstatOrNull2(canonical);
  if (stat === null) {
    return { ok: true, identity: { path: canonical, lock: `${canonical}.lock`, device: null, inode: null, links: null }, failure: null };
  }
  if (stat.isSymbolicLink()) {
    return refuse2(
      "journal_identity_unstable",
      `a symlink appeared at the canonical journal name "${canonical}" after it was resolved`
    );
  }
  if (!stat.isFile()) {
    return refuse2(
      "journal_identity_unstable",
      `canonical journal name "${canonical}" does not name a regular file`
    );
  }
  if (stat.nlink > 1) {
    return refuse2(
      "journal_identity_ambiguous",
      `journal at "${canonical}" is one physical file with ${stat.nlink} names (hard links) \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused (remove the extra link, or give each producer its own journal)`
    );
  }
  return {
    ok: true,
    identity: { path: canonical, lock: `${canonical}.lock`, device: stat.dev, inode: stat.ino, links: stat.nlink },
    failure: null
  };
}
function journalIdentityDrift(locked, current) {
  if (current.path !== locked.path) {
    return `the journal path now resolves to "${current.path}" while the lock is held on "${locked.path}" \u2014 refusing to write to a destination this writer does not hold`;
  }
  if (locked.inode !== null && (current.inode !== locked.inode || current.device !== locked.device)) {
    return `the journal at "${locked.path}" was replaced under the lock (device/inode ${locked.device}/${locked.inode} \u2192 ${current.device}/${current.inode})`;
  }
  return null;
}
function journalLockPath(paths) {
  const resolved = resolveJournalIdentity(paths.journal);
  if (!resolved.ok) throw new JournalIdentityError(resolved.failure);
  return resolved.identity.lock;
}
var JOURNAL_LOCK_MAX_ATTEMPTS = 600;
var JOURNAL_LOCK_WAIT_MS = 20;
function sleepSync(ms) {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function discardLockGrant(grant) {
  if (grant && grant.fd !== null) closeQuietly(grant.fd);
}
function lockRefusal(code, message) {
  return { grant: null, failure: { code, message } };
}
function asLockGrant(value, lockPath2) {
  if (typeof value !== "object" || value === null) return null;
  const claim = value;
  if (claim.path !== lockPath2) return null;
  if (typeof claim.device !== "number" || !Number.isFinite(claim.device)) return null;
  if (typeof claim.inode !== "number" || !Number.isFinite(claim.inode)) return null;
  if (claim.fd !== null && (typeof claim.fd !== "number" || !Number.isInteger(claim.fd) || claim.fd < 0)) return null;
  return {
    path: claim.path,
    device: claim.device,
    inode: claim.inode,
    fd: typeof claim.fd === "number" ? claim.fd : null
  };
}
function sameLockObject(a, b) {
  return a === b || a.path === b.path && a.device === b.device && a.inode === b.inode;
}
function discardDuplicateGrant(candidate, retained) {
  if (candidate === null || candidate === retained) return;
  if (candidate.fd !== null && candidate.fd !== retained.fd) closeQuietly(candidate.fd);
}
function acquireJournalLockHeld(lockPath2, io, options) {
  const acquire = io.acquireLock ?? defaultJournalIo.acquireLock;
  const attempts = Math.max(1, options.lock_max_attempts ?? JOURNAL_LOCK_MAX_ATTEMPTS);
  const wait = Math.max(0, options.lock_wait_ms ?? JOURNAL_LOCK_WAIT_MS);
  for (let i = 0; i < attempts; i += 1) {
    const publication = openLockPublication(lockPath2);
    let got;
    try {
      got = acquire(lockPath2);
    } catch (err) {
      discardLockGrant(closeLockPublication(publication));
      return lockRefusal(
        "journal_lock_failed",
        `journal lock could not be evaluated at ${lockPath2}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    const published = closeLockPublication(publication);
    if (got) {
      const returned = asLockGrant(got, lockPath2);
      if (published !== null) {
        if (returned !== null && !sameLockObject(returned, published)) {
          discardDuplicateGrant(returned, published);
          discardLockGrant(published);
          return lockRefusal(
            "journal_lock_failed",
            `the acquisition of the journal lock at ${lockPath2} returned a lock object that is not the one its own primitive created for this call \u2014 refusing to hold an exclusion whose identity the acquisition disputes`
          );
        }
        discardDuplicateGrant(returned, published);
        return { grant: published, failure: null };
      }
      if (returned !== null) return { grant: returned, failure: null };
      return lockRefusal(
        "journal_lock_failed",
        `the journal lock at ${lockPath2} was reported as taken by an acquisition that named no lock object \u2014 refusing to mutate under an exclusion this writer cannot identify, and leaving that lock in place rather than deleting an object it cannot recognise as its own`
      );
    }
    discardLockGrant(published);
    if (i < attempts - 1) sleepSync(wait);
  }
  return lockRefusal(
    "journal_lock_unavailable",
    `journal lock at ${lockPath2} is held by another writer after ${attempts} attempts \u2014 refusing to append without exclusive access (remove the lock only after confirming no writer is live)`
  );
}
function acquireJournalLock(lockPath2, io = defaultJournalIo, options = {}) {
  const held = acquireJournalLockHeld(lockPath2, io, options);
  discardLockGrant(held.grant);
  return held.failure;
}
function releaseJournalLock(lockPath2, io = defaultJournalIo) {
  const release = io.releaseLock ?? defaultJournalIo.releaseLock;
  try {
    release(lockPath2);
  } catch {
  }
}
function statOrNull(target) {
  try {
    return fs13.statSync(target);
  } catch {
    return null;
  }
}
function fstatOrNull(fd) {
  try {
    return fs13.fstatSync(fd);
  } catch {
    return null;
  }
}
function closeQuietly(fd) {
  try {
    fs13.closeSync(fd);
  } catch {
  }
}
var JOURNAL_ACCESS_FLAGS = {
  append: "a+",
  truncate: "r+",
  read: "r"
};
function acquireJournalAuthority(journalPath, io = defaultJournalIo, lockOptions = {}, access = "read", checkpointPath = null) {
  const resolved = resolveJournalIdentity(journalPath);
  if (!resolved.ok) return { ok: false, authority: null, identity: null, failure: resolved.failure };
  const identity = resolved.identity;
  const acquisition = acquireJournalLockHeld(identity.lock, io, lockOptions);
  if (acquisition.failure !== null) return { ok: false, authority: null, identity, failure: acquisition.failure };
  const grant = acquisition.grant;
  const journalParent = path17.dirname(identity.path);
  const parentStat = statOrNull(journalParent);
  const parentDevice = parentStat !== null ? parentStat.dev : null;
  const parentInode = parentStat !== null ? parentStat.ino : null;
  const checkpointParentPath = checkpointPath === null ? null : canonicalJournalPath(path17.dirname(checkpointPath));
  const checkpointCanonical = checkpointParentPath === null || checkpointPath === null ? null : path17.join(checkpointParentPath, path17.basename(checkpointPath));
  const checkpointParent = checkpointParentPath === null || checkpointParentPath === journalParent ? null : checkpointParentPath;
  let checkpointParentPin = null;
  let handle = null;
  let released = false;
  const unstable = (message) => ({ code: "journal_identity_unstable", message });
  const ambiguous = (message) => ({ code: "journal_identity_ambiguous", message });
  const pin = () => {
    const present = lstatOrNull2(identity.path);
    if (present === null) return null;
    if (present.isSymbolicLink() || !present.isFile()) {
      return unstable(`canonical journal name "${identity.path}" no longer names a regular file`);
    }
    let fd = null;
    let writable = false;
    try {
      fd = fs13.openSync(identity.path, JOURNAL_ACCESS_FLAGS[access]);
      writable = access !== "read";
    } catch {
      fd = null;
    }
    if (fd === null) {
      try {
        fd = fs13.openSync(identity.path, "r");
        writable = false;
      } catch (err) {
        return unstable(
          `the journal at "${identity.path}" could not be opened for ${access}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
    const st = fstatOrNull(fd);
    if (st === null || st.dev !== present.dev || st.ino !== present.ino) {
      closeQuietly(fd);
      return unstable(`the journal at "${identity.path}" was replaced while it was being opened`);
    }
    if (st.nlink > 1) {
      closeQuietly(fd);
      return ambiguous(
        `journal at "${identity.path}" is one physical file with ${st.nlink} names (hard links) \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused`
      );
    }
    handle = { path: identity.path, fd, device: st.dev, inode: st.ino, writable };
    return null;
  };
  const pinCheckpointParent = () => {
    if (checkpointParent === null || checkpointParentPin !== null) return;
    let fd = null;
    try {
      fd = fs13.openSync(checkpointParent, "r");
    } catch {
      fd = null;
    }
    const st = fd !== null ? fstatOrNull(fd) : statOrNull(checkpointParent);
    if (st === null || !st.isDirectory()) {
      if (fd !== null) closeQuietly(fd);
      return;
    }
    checkpointParentPin = { device: st.dev, inode: st.ino, fd };
  };
  const verify = (stage) => {
    if (handle !== null) {
      const st = fstatOrNull(handle.fd);
      if (st === null) {
        return unstable(`the retained handle on "${identity.path}" can no longer be inspected ${stage}`);
      }
      if (st.dev !== handle.device || st.ino !== handle.inode) {
        return unstable(`the retained handle on "${identity.path}" no longer names the locked file ${stage}`);
      }
      if (st.nlink > 1) {
        return ambiguous(
          `the journal this writer holds gained a second name (${st.nlink} hard links) ${stage} \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused (remove the extra link, or give each producer its own journal)`
        );
      }
      if (st.nlink < 1) {
        return unstable(`the journal this writer holds was unlinked ${stage} \u2014 its canonical name is gone`);
      }
    }
    const named = lstatOrNull2(identity.path);
    if (handle !== null) {
      if (named === null) return unstable(`canonical journal name "${identity.path}" disappeared ${stage}`);
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.dev !== handle.device || named.ino !== handle.inode) {
        return unstable(
          `canonical journal name "${identity.path}" now names a different physical file ${stage} (device/inode ${handle.device}/${handle.inode} \u2192 ${named.dev}/${named.ino})`
        );
      }
    } else if (named !== null) {
      if (named.isSymbolicLink() || !named.isFile()) {
        return unstable(`canonical journal name "${identity.path}" no longer names a regular file ${stage}`);
      }
      if (named.nlink > 1) {
        return ambiguous(
          `the journal at "${identity.path}" has ${named.nlink} names ${stage} \u2014 a path-keyed lock cannot serialise writers that name it differently, so this operation is refused`
        );
      }
    }
    if (parentInode !== null && parentDevice !== null) {
      const parentNow = statOrNull(path17.dirname(identity.path));
      if (parentNow === null || parentNow.dev !== parentDevice || parentNow.ino !== parentInode) {
        return unstable(
          `the directory holding "${identity.path}" and its lock was replaced ${stage} \u2014 this writer's exclusion moved with the old directory and no longer covers this path`
        );
      }
    }
    if (grant.fd !== null) {
      const heldLock = fstatOrNull(grant.fd);
      if (heldLock === null || heldLock.dev !== grant.device || heldLock.ino !== grant.inode) {
        return unstable(
          `the lock object this writer acquired at "${identity.lock}" can no longer be inspected ${stage}`
        );
      }
    }
    const lockNow = lstatOrNull2(identity.lock);
    if (lockNow === null || !lockNow.isDirectory() || lockNow.dev !== grant.device || lockNow.ino !== grant.inode) {
      return unstable(
        `the lock this writer acquired is no longer the lock at "${identity.lock}" ${stage} \u2014 another holder now owns that exclusion, so this operation is refused`
      );
    }
    const current = resolveJournalIdentity(journalPath);
    if (!current.ok) return current.failure;
    const drift = journalIdentityDrift(identity, current.identity);
    if (drift) return unstable(`${drift} (${stage})`);
    if (checkpointPath !== null) {
      pinCheckpointParent();
      const pinned2 = checkpointParentPin;
      if (checkpointParent !== null && pinned2 !== null) {
        if (pinned2.fd !== null) {
          const heldDir = fstatOrNull(pinned2.fd);
          if (heldDir === null || heldDir.dev !== pinned2.device || heldDir.ino !== pinned2.inode) {
            return unstable(
              `the directory holding the checkpoint "${checkpointCanonical}" can no longer be inspected ${stage}`
            );
          }
        }
        const parentNow = statOrNull(checkpointParent);
        if (parentNow === null || parentNow.dev !== pinned2.device || parentNow.ino !== pinned2.inode) {
          return unstable(
            `the directory holding the checkpoint "${checkpointCanonical}" was replaced ${stage} \u2014 this writer's exclusion does not cover the checkpoint it was about to write`
          );
        }
      }
      const parentNamedNow = canonicalJournalPath(path17.dirname(checkpointPath));
      if (parentNamedNow !== checkpointParentPath) {
        return unstable(
          `the checkpoint "${checkpointPath}" now resolves into "${parentNamedNow}" rather than "${checkpointParentPath}" ${stage} \u2014 this writer holds the directory it was granted, not that one`
        );
      }
    }
    return null;
  };
  const release = () => {
    if (released) return;
    released = true;
    if (handle !== null) {
      closeQuietly(handle.fd);
      handle = null;
    }
    const pinnedCheckpointParent = checkpointParentPin;
    if (pinnedCheckpointParent !== null && pinnedCheckpointParent.fd !== null) {
      closeQuietly(pinnedCheckpointParent.fd);
      checkpointParentPin = { ...pinnedCheckpointParent, fd: null };
    }
    const lockNow = lstatOrNull2(identity.lock);
    const stillOurs = lockNow !== null && lockNow.isDirectory() && lockNow.dev === grant.device && lockNow.ino === grant.inode;
    discardLockGrant(grant);
    if (stillOurs) {
      releaseJournalLock(identity.lock, io);
      return;
    }
  };
  const failClosed = (failure) => {
    release();
    return { ok: false, authority: null, identity, failure };
  };
  const pinned = pin();
  if (pinned) return failClosed(pinned);
  const held = verify("when the lock was taken");
  if (held) return failClosed(held);
  const authority = {
    identity,
    get handle() {
      return handle;
    },
    bind(target) {
      const gate = (stage) => {
        const failure = verify(stage);
        if (failure) throw new JournalAuthorityDetachedError(failure);
      };
      const forPath = (p) => {
        if (p !== identity.path) return null;
        if (handle !== null) return { ...handle, guard: gate };
        return { path: identity.path, fd: UNPINNED_FD, device: -1, inode: -1, writable: false, guard: gate };
      };
      const checkpointBinding = {
        path: checkpointCanonical ?? identity.path,
        fd: UNPINNED_FD,
        device: -1,
        inode: -1,
        writable: false,
        guard: gate
      };
      return {
        ...target,
        readAll: (p) => target.readAll(p, forPath(p)),
        appendLine: (p, text) => target.appendLine(p, text, forPath(p)),
        truncate: (p, size) => target.truncate(p, size, forPath(p)),
        writeCheckpoint: (p, content) => target.writeCheckpoint(p, content, checkpointBinding)
      };
    },
    verify,
    adopt(stage) {
      if (handle === null) {
        const opened = pin();
        if (opened) return opened;
      }
      return verify(stage);
    },
    release
  };
  return { ok: true, authority, identity, failure: null };
}

// src/domains/telemetry/capture/receipt-journal.ts
var RECEIPT_CONTRACT_VERSION = "guild.observability.v1";
var RECEIPT_DISPOSITIONS = Object.freeze([
  "succeeded",
  "refused",
  "unsupported",
  "failed",
  "degraded"
]);
var OBSERVATION_STATES = Object.freeze([
  "checked_clean",
  "not_applicable",
  "not_observed",
  "observation_failed"
]);
var RECEIPT_EVENT_NAMES = Object.freeze([
  "session.start",
  "prompt.submit",
  "tool.before",
  "tool.after",
  "context.compact",
  "task.dispatch",
  "task.collect",
  "run.resume",
  "run.stop",
  "session.end",
  "subagent.start",
  "tool.batch",
  "package.render",
  "package.install",
  "package.activate",
  "package.update",
  "runtime.verify",
  "receipt.append",
  "receipt.reconcile",
  "migration.shadow",
  "migration.cutover",
  "migration.rollback"
]);
var RECEIPT_OUTCOME_TYPES = Object.freeze([
  "guild.lifecycle_outcome.v1",
  "guild.normalized_event_outcome.v1",
  "guild.support_transition_outcome.v1",
  "guild.capability_outcome.v1",
  "guild.policy_outcome.v1",
  "guild.receipt_outcome.v1",
  "guild.reconciliation_outcome.v1",
  "guild.boundary_outcome.v1",
  "guild.migration_outcome.v1",
  "guild.version_compatibility_outcome.v1"
]);
function makeReceiptInput(input) {
  return {
    run_id: input.run_id,
    operation_id: input.operation_id,
    correlation_id: input.correlation_id,
    event_id: input.event_id,
    causation_id: input.causation_id ?? null,
    scenario_id: input.scenario_id ?? null,
    event_name: input.event_name,
    outcome_type: input.outcome_type,
    disposition: input.disposition,
    observation_state: input.observation_state,
    input_hash: input.input_hash,
    output_hash: input.output_hash ?? null,
    terminal: input.terminal,
    recorded_at: input.recorded_at,
    observed_at: input.observed_at ?? null,
    versions: input.versions,
    affected_event_range: input.affected_event_range ?? null
  };
}
function canonicalJson2(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson2).join(",")}]`;
  const obj = value;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson2(obj[k])}`).join(",")}}`;
}
function sha2562(text) {
  return `sha256:${crypto5.createHash("sha256").update(text, "utf8").digest("hex")}`;
}
function sealReceiptRecord(input) {
  const body = {
    ...makeReceiptInput(input),
    schema_version: "guild.receipt_record.v1",
    sequence: input.sequence
  };
  return { ...body, record_hash: sha2562(canonicalJson2(body)) };
}
function verifyReceiptRecord(record) {
  const { record_hash, ...body } = record;
  return typeof record_hash === "string" && sha2562(canonicalJson2(body)) === record_hash;
}
function isValidCheckpointShape(value) {
  if (!value || typeof value !== "object") return false;
  const c = value;
  if (c.schema_version !== "guild.receipt_checkpoint.v1") return false;
  if (typeof c.run_id !== "string" || c.run_id.length === 0) return false;
  if (typeof c.last_sequence !== "number" || !Number.isInteger(c.last_sequence) || c.last_sequence < 0) return false;
  if (typeof c.record_count !== "number" || !Number.isInteger(c.record_count) || c.record_count < 0) return false;
  if (c.last_event_id !== null && (typeof c.last_event_id !== "string" || c.last_event_id.length === 0)) return false;
  if (typeof c.updated_at !== "string" || c.updated_at.length === 0) return false;
  if (typeof c.contract_version !== "string" || c.contract_version.length === 0) return false;
  return true;
}
function readCheckpointState(checkpointPath, io = defaultJournalIo) {
  const raw = io.readAll(checkpointPath);
  if (raw === null) return { state: "absent", checkpoint: null };
  if (raw.trim().length === 0) return { state: "malformed", checkpoint: null };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: "malformed", checkpoint: null };
  }
  if (!isValidCheckpointShape(parsed)) return { state: "malformed", checkpoint: null };
  return { state: "present", checkpoint: parsed };
}
function readCheckpoint(checkpointPath, io = defaultJournalIo) {
  return readCheckpointState(checkpointPath, io).checkpoint;
}
function checkpointsIdentical(a, b) {
  return a.schema_version === b.schema_version && a.run_id === b.run_id && a.last_sequence === b.last_sequence && a.last_event_id === b.last_event_id && a.record_count === b.record_count && a.updated_at === b.updated_at && a.contract_version === b.contract_version;
}
function highestSequenceRecord(records) {
  let best = null;
  for (const r of records) if (!best || r.sequence >= best.sequence) best = r;
  return best;
}
function compareCheckpointToJournal(read, scan, run_id) {
  const journalLast = highestSequenceRecord(scan.records);
  if (read.state === "malformed") {
    return [{ code: "checkpoint_malformed", expected: run_id, actual: null }];
  }
  if (read.state === "absent" || read.checkpoint === null) {
    if (scan.record_count === 0) return [];
    return [{ code: "checkpoint_missing", expected: scan.last_sequence, actual: null }];
  }
  const cp = read.checkpoint;
  const out = [];
  if (cp.run_id !== run_id) out.push({ code: "checkpoint_run_mismatch", expected: run_id, actual: cp.run_id });
  if (cp.contract_version !== RECEIPT_CONTRACT_VERSION) {
    out.push({ code: "checkpoint_contract_mismatch", expected: RECEIPT_CONTRACT_VERSION, actual: cp.contract_version });
  }
  if (cp.last_sequence !== scan.last_sequence) {
    out.push({ code: "checkpoint_sequence_mismatch", expected: scan.last_sequence, actual: cp.last_sequence });
  }
  if (cp.record_count !== scan.record_count) {
    out.push({ code: "checkpoint_count_mismatch", expected: scan.record_count, actual: cp.record_count });
  }
  if (cp.last_event_id !== (journalLast?.event_id ?? null)) {
    out.push({ code: "checkpoint_event_mismatch", expected: journalLast?.event_id ?? null, actual: cp.last_event_id });
  }
  if (journalLast && cp.updated_at !== journalLast.recorded_at) {
    out.push({ code: "checkpoint_timestamp_mismatch", expected: journalLast.recorded_at, actual: cp.updated_at });
  }
  return out;
}
function analyzeReceiptRecords(records) {
  const seen = /* @__PURE__ */ new Map();
  const duplicate_sequences = [];
  const regressing_sequences = [];
  let prev = 0;
  for (const r of records) {
    seen.set(r.sequence, (seen.get(r.sequence) ?? 0) + 1);
    if ((seen.get(r.sequence) ?? 0) === 2) duplicate_sequences.push(r.sequence);
    if (r.sequence <= prev) regressing_sequences.push(r.sequence);
    prev = Math.max(prev, r.sequence);
  }
  const eventCounts = /* @__PURE__ */ new Map();
  const duplicate_event_ids = [];
  for (const r of records) {
    const n = (eventCounts.get(r.event_id) ?? 0) + 1;
    eventCounts.set(r.event_id, n);
    if (n === 2) duplicate_event_ids.push(r.event_id);
  }
  const bySequence = /* @__PURE__ */ new Map();
  for (const r of records) if (!bySequence.has(r.event_id)) bySequence.set(r.event_id, r.sequence);
  const order_violations = [];
  for (const r of records) {
    if (!r.causation_id) continue;
    const causeSeq = bySequence.get(r.causation_id) ?? null;
    if (causeSeq === null) {
      order_violations.push({
        event_id: r.event_id,
        sequence: r.sequence,
        reason: "cause_missing",
        causation_id: r.causation_id,
        cause_sequence: null
      });
    } else if (causeSeq >= r.sequence) {
      order_violations.push({
        event_id: r.event_id,
        sequence: r.sequence,
        reason: "cause_not_before_effect",
        causation_id: r.causation_id,
        cause_sequence: causeSeq
      });
    }
  }
  const lineageMap = /* @__PURE__ */ new Map();
  const run_ids = [];
  for (const r of records) {
    if (!run_ids.includes(r.run_id)) run_ids.push(r.run_id);
    let l = lineageMap.get(r.correlation_id);
    if (!l) {
      l = { correlation_id: r.correlation_id, operation_ids: [], event_ids: [] };
      lineageMap.set(r.correlation_id, l);
    }
    if (!l.operation_ids.includes(r.operation_id)) l.operation_ids.push(r.operation_id);
    l.event_ids.push(r.event_id);
  }
  const lineages = [...lineageMap.values()];
  const split_lineages = lineages.filter((l) => l.operation_ids.length > 1).map((l) => l.correlation_id);
  let structural_integrity = "intact";
  if (order_violations.length > 0 || duplicate_sequences.length > 0 || regressing_sequences.length > 0) {
    structural_integrity = "order_violation";
  } else if (split_lineages.length > 0 || run_ids.length > 1 || duplicate_event_ids.length > 0) {
    structural_integrity = "lineage_violation";
  }
  let observation_state = "checked_clean";
  if (records.length === 0) observation_state = "not_observed";
  else if (records.some((r) => r.observation_state === "observation_failed")) observation_state = "observation_failed";
  else if (records.some((r) => r.observation_state === "not_observed")) observation_state = "not_observed";
  return {
    duplicate_sequences,
    regressing_sequences,
    duplicate_event_ids,
    order_violations,
    lineages,
    split_lineages,
    run_ids,
    structural_integrity,
    observation_state
  };
}
var REQUIRED_STRING_FIELDS = [
  "run_id",
  "operation_id",
  "correlation_id",
  "event_id",
  "input_hash",
  "recorded_at"
];
function isValidReceiptRecordShape(value) {
  if (!value || typeof value !== "object") return false;
  const r = value;
  if (r.schema_version !== "guild.receipt_record.v1") return false;
  if (typeof r.sequence !== "number" || !Number.isInteger(r.sequence) || r.sequence < 1) return false;
  for (const f of REQUIRED_STRING_FIELDS) {
    if (typeof r[f] !== "string" || r[f].length === 0) return false;
  }
  if (!RECEIPT_DISPOSITIONS.includes(r.disposition)) return false;
  if (!OBSERVATION_STATES.includes(r.observation_state)) return false;
  if (!RECEIPT_EVENT_NAMES.includes(r.event_name)) return false;
  if (!RECEIPT_OUTCOME_TYPES.includes(r.outcome_type)) return false;
  const v = r.versions;
  if (!v || typeof v !== "object") return false;
  for (const f of ["host_id", "host_version", "runtime_version", "source_version", "contract_version"]) {
    if (typeof v[f] !== "string" || v[f].length === 0) return false;
  }
  return true;
}
function scanReceiptJournal(journalPath, io = defaultJournalIo) {
  const raw = io.readAll(journalPath);
  const empty = (integrity2) => ({
    schema_version: "guild.receipt_scan.v1",
    records: [],
    rejected: [],
    integrity: integrity2,
    observation_state: "not_observed",
    blocks_clean_close: true,
    last_sequence: 0,
    record_count: 0,
    duplicate_sequences: [],
    regressing_sequences: [],
    duplicate_event_ids: [],
    order_violations: [],
    lineages: [],
    split_lineages: [],
    run_ids: []
  });
  if (raw === null) return empty("absent");
  if (raw.length === 0) return empty("absent");
  const endsWithNewline = raw.endsWith("\n");
  const lines = raw.split("\n");
  if (endsWithNewline) lines.pop();
  const records = [];
  const rejected = [];
  lines.forEach((line, i) => {
    const lineNumber = i + 1;
    const isLast = i === lines.length - 1;
    const isTornTail = isLast && !endsWithNewline;
    if (line.length === 0) {
      if (!isTornTail) rejected.push({ line_number: lineNumber, reason: "unparsable" });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "unparsable" });
      return;
    }
    if (!isValidReceiptRecordShape(parsed)) {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "schema_invalid" });
      return;
    }
    if (!verifyReceiptRecord(parsed)) {
      rejected.push({ line_number: lineNumber, reason: isTornTail ? "truncated" : "hash_mismatch" });
      return;
    }
    records.push(parsed);
  });
  const analysis = analyzeReceiptRecords(records);
  let integrity = analysis.structural_integrity;
  if (rejected.some((r) => r.reason === "hash_mismatch" || r.reason === "unparsable" || r.reason === "schema_invalid")) {
    integrity = "corrupt";
  } else if (rejected.some((r) => r.reason === "truncated")) {
    integrity = "truncated_tail";
  }
  const observation_state = analysis.observation_state === "checked_clean" && integrity !== "intact" ? "not_observed" : analysis.observation_state;
  return {
    schema_version: "guild.receipt_scan.v1",
    records,
    rejected,
    integrity,
    observation_state,
    blocks_clean_close: observation_state !== "checked_clean" || integrity !== "intact",
    last_sequence: records.reduce((m, r) => Math.max(m, r.sequence), 0),
    record_count: records.length,
    duplicate_sequences: analysis.duplicate_sequences,
    regressing_sequences: analysis.regressing_sequences,
    duplicate_event_ids: analysis.duplicate_event_ids,
    order_violations: analysis.order_violations,
    lineages: analysis.lineages,
    split_lineages: analysis.split_lineages,
    run_ids: analysis.run_ids
  };
}
function validateInput(input) {
  for (const f of REQUIRED_STRING_FIELDS) {
    const v = input[f];
    if (typeof v !== "string" || v.length === 0) return `missing or empty field: ${f}`;
  }
  if (!RECEIPT_DISPOSITIONS.includes(input.disposition)) return `disposition outside closed vocabulary: ${String(input.disposition)}`;
  if (!OBSERVATION_STATES.includes(input.observation_state)) return `observation_state outside closed vocabulary: ${String(input.observation_state)}`;
  if (!RECEIPT_EVENT_NAMES.includes(input.event_name)) return `event_name outside closed vocabulary: ${String(input.event_name)}`;
  if (!RECEIPT_OUTCOME_TYPES.includes(input.outcome_type)) return `outcome_type outside closed vocabulary: ${String(input.outcome_type)}`;
  if (!input.versions || typeof input.versions !== "object") return "missing versions";
  for (const f of ["host_id", "host_version", "runtime_version", "source_version", "contract_version"]) {
    if (typeof input.versions[f] !== "string" || input.versions[f].length === 0) return `missing or empty versions.${f}`;
  }
  return null;
}
function failed(input, code, message, disposition = "failed") {
  return {
    schema_version: "guild.receipt_outcome.v1",
    type: "guild.receipt_outcome.v1",
    disposition,
    event_id: input.event_id,
    operation_id: input.operation_id,
    sequence: null,
    observation_state: "observation_failed",
    durable: false,
    blocks_dependent_completion: true,
    checkpoint: null,
    record: null,
    failure: { code, message }
  };
}
function appendReceipt(paths, input, io = defaultJournalIo, lockOptions = {}, options = {}) {
  const invalid = validateInput(input);
  if (invalid) return failed(input, "invalid_record", invalid);
  const acquired = acquireJournalAuthority(paths.journal, io, lockOptions, "append", paths.checkpoint);
  if (!acquired.ok) return failed(input, acquired.failure.code, acquired.failure.message);
  const authority = acquired.authority;
  try {
    return appendLocked({ journal: authority.identity.path, checkpoint: paths.checkpoint }, input, io, authority, options);
  } finally {
    authority.release();
  }
}
function appendLocked(paths, input, io, authority, options) {
  const bound = authority.bind(io);
  const scan = scanReceiptJournal(paths.journal, bound);
  if (scan.integrity !== "intact" && scan.integrity !== "absent") {
    return failed(
      input,
      "journal_not_reconciled",
      `journal integrity is "${scan.integrity}" \u2014 reconcile before appending`
    );
  }
  if (scan.records.some((r) => r.event_id === input.event_id)) {
    return {
      ...failed(input, "duplicate_event_id", `event_id already present: ${input.event_id}`, "refused"),
      observation_state: input.observation_state,
      blocks_dependent_completion: false
    };
  }
  if (options.uniqueOperation && scan.records.some((r) => r.operation_id === input.operation_id)) {
    return {
      ...failed(input, "duplicate_operation_id", `operation_id already present: ${input.operation_id}`, "refused"),
      observation_state: input.observation_state,
      blocks_dependent_completion: false
    };
  }
  if (input.causation_id && !scan.records.some((r) => r.event_id === input.causation_id)) {
    return failed(input, "unknown_causation", `causation_id not present in journal: ${input.causation_id}`);
  }
  const foreignRun = scan.records.find((r) => r.run_id !== input.run_id);
  if (foreignRun) {
    return failed(
      input,
      "foreign_run_id",
      `journal belongs to run "${foreignRun.run_id}" \u2014 refusing to append run "${input.run_id}"`
    );
  }
  const otherOperation = scan.records.find(
    (r) => r.correlation_id === input.correlation_id && r.operation_id !== input.operation_id
  );
  if (otherOperation) {
    return failed(
      input,
      "correlation_lineage_split",
      `correlation_id "${input.correlation_id}" already resolves to operation "${otherOperation.operation_id}" \u2014 refusing to split it across "${input.operation_id}"`
    );
  }
  const record = sealReceiptRecord({ ...input, sequence: scan.last_sequence + 1 });
  const beforeAppend = authority.verify("before the append");
  if (beforeAppend) return failed(input, beforeAppend.code, beforeAppend.message);
  try {
    bound.appendLine(paths.journal, `${JSON.stringify(record)}
`);
  } catch (err) {
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "journal_append_failed", err instanceof Error ? err.message : String(err));
  }
  const afterAppend = authority.adopt("after the append");
  if (afterAppend) return failed(input, afterAppend.code, afterAppend.message);
  const after = scanReceiptJournal(paths.journal, bound);
  const landed = after.records.find((r) => r.sequence === record.sequence && r.event_id === record.event_id);
  if (!landed || landed.record_hash !== record.record_hash) {
    return failed(
      input,
      "journal_append_unverified",
      `journal does not hold the sealed record for sequence ${record.sequence} after the append`
    );
  }
  if (after.integrity !== "intact" || after.record_count !== scan.record_count + 1) {
    return failed(
      input,
      "journal_append_unverified",
      `journal reads "${after.integrity}" with ${after.record_count} records after appending sequence ${record.sequence} (expected "intact" with ${scan.record_count + 1})`
    );
  }
  const checkpoint = {
    schema_version: "guild.receipt_checkpoint.v1",
    run_id: record.run_id,
    last_sequence: record.sequence,
    last_event_id: record.event_id,
    record_count: scan.record_count + 1,
    updated_at: record.recorded_at,
    contract_version: RECEIPT_CONTRACT_VERSION
  };
  const beforeCheckpoint = authority.verify("before the checkpoint replacement");
  if (beforeCheckpoint) return failed(input, beforeCheckpoint.code, beforeCheckpoint.message);
  try {
    bound.writeCheckpoint(paths.checkpoint, `${JSON.stringify(checkpoint, null, 2)}
`);
  } catch (err) {
    if (err instanceof JournalAuthorityDetachedError) {
      return failed(input, err.failure.code, err.failure.message);
    }
    return failed(input, "checkpoint_write_failed", err instanceof Error ? err.message : String(err));
  }
  const persisted = readCheckpointState(paths.checkpoint, io);
  if (persisted.state !== "present" || !checkpointsIdentical(persisted.checkpoint, checkpoint)) {
    return failed(
      input,
      "checkpoint_write_unverified",
      `checkpoint on disk reads "${persisted.state}" and does not match the checkpoint written for sequence ${record.sequence}`
    );
  }
  const beforeClaim = authority.verify("before the durable claim");
  if (beforeClaim) return failed(input, beforeClaim.code, beforeClaim.message);
  const blocked = input.observation_state === "not_observed" || input.observation_state === "observation_failed";
  return {
    schema_version: "guild.receipt_outcome.v1",
    type: "guild.receipt_outcome.v1",
    disposition: input.disposition,
    event_id: record.event_id,
    operation_id: record.operation_id,
    sequence: record.sequence,
    observation_state: record.observation_state,
    durable: true,
    blocks_dependent_completion: blocked,
    checkpoint,
    record,
    failure: null
  };
}
function repairTornTail(journalPath, io = defaultJournalIo, lockOptions = {}) {
  const refused = (code, message, target) => {
    const integrity = scanReceiptJournal(target, io).integrity;
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: integrity,
      integrity_after: integrity,
      removed_bytes: 0,
      failure: { code, message }
    };
  };
  const acquired = acquireJournalAuthority(journalPath, io, lockOptions, "truncate");
  if (!acquired.ok) {
    return refused(acquired.failure.code, acquired.failure.message, acquired.identity?.path ?? journalPath);
  }
  const authority = acquired.authority;
  try {
    return repairTornTailLocked(authority, io);
  } finally {
    authority.release();
  }
}
function repairTornTailLocked(authority, io) {
  const journalPath = authority.identity.path;
  const bound = authority.bind(io);
  const before = scanReceiptJournal(journalPath, bound);
  if (before.integrity !== "truncated_tail") {
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "refused",
      integrity_before: before.integrity,
      integrity_after: before.integrity,
      removed_bytes: 0,
      failure: {
        code: "not_repairable",
        message: `journal integrity is "${before.integrity}" \u2014 only a torn tail is repairable here`
      }
    };
  }
  const raw = bound.readAll(journalPath) ?? "";
  const keepChars = raw.lastIndexOf("\n") + 1;
  const totalBytes = Buffer.byteLength(raw, "utf8");
  const keep = Buffer.byteLength(raw.slice(0, keepChars), "utf8");
  const beforeTruncate = authority.verify("before the truncation");
  if (beforeTruncate) {
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: before.integrity,
      integrity_after: before.integrity,
      removed_bytes: 0,
      failure: { code: beforeTruncate.code, message: beforeTruncate.message }
    };
  }
  try {
    bound.truncate(journalPath, keep);
  } catch (err) {
    const detached = err instanceof JournalAuthorityDetachedError;
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: before.integrity,
      integrity_after: before.integrity,
      removed_bytes: 0,
      failure: detached ? { code: err.failure.code, message: err.failure.message } : { code: "repair_failed", message: err instanceof Error ? err.message : String(err) }
    };
  }
  const afterTruncate = authority.verify("before the repair is reported successful");
  if (afterTruncate) {
    return {
      schema_version: "guild.receipt_repair_outcome.v1",
      disposition: "failed",
      integrity_before: before.integrity,
      integrity_after: scanReceiptJournal(journalPath, bound).integrity,
      removed_bytes: totalBytes - keep,
      failure: { code: afterTruncate.code, message: afterTruncate.message }
    };
  }
  return {
    schema_version: "guild.receipt_repair_outcome.v1",
    disposition: "succeeded",
    integrity_before: before.integrity,
    integrity_after: scanReceiptJournal(journalPath, bound).integrity,
    removed_bytes: totalBytes - keep,
    failure: null
  };
}

// src/domains/telemetry/capture/receipt-reconcile.ts
var INVALID_RECOVERY_REASONS = /* @__PURE__ */ new Set([
  "schema_invalid",
  "hash_mismatch",
  "foreign_run",
  "outside_declared_gap",
  "duplicate_sequence",
  "duplicate_event_id",
  "unknown_causation",
  "cause_not_before_effect"
]);
var REPAIR_ACCESS_DENIALS = /* @__PURE__ */ new Set([
  "repair_lock_unavailable",
  "repair_lock_failed",
  "repair_identity_ambiguous",
  "repair_identity_unstable"
]);
function payloadHash(record) {
  return `${record.input_hash}|${record.output_hash ?? "null"}`;
}
function toRuns(missing) {
  const runs = [];
  for (const n of missing) {
    const last = runs[runs.length - 1];
    if (last && n === last.to + 1) last.to = n;
    else runs.push({ from: n, to: n });
  }
  return runs;
}
var highest = highestSequenceRecord;
function candidateSortKey(rec) {
  const anyRec = rec;
  const seq = typeof anyRec.sequence === "number" && Number.isFinite(anyRec.sequence) ? anyRec.sequence : Number.MAX_SAFE_INTEGER;
  const eventId = typeof anyRec.event_id === "string" ? anyRec.event_id : "";
  const recordHash = typeof anyRec.record_hash === "string" ? anyRec.record_hash : "";
  return [seq, eventId, recordHash];
}
function compareCandidates(a, b) {
  const [as, ae, ah] = candidateSortKey(a);
  const [bs, be, bh] = candidateSortKey(b);
  if (as !== bs) return as - bs;
  if (ae !== be) return ae < be ? -1 : 1;
  if (ah !== bh) return ah < bh ? -1 : 1;
  return 0;
}
function structuralRejection(rec, ctx) {
  if (!isValidReceiptRecordShape(rec)) return "schema_invalid";
  if (!verifyReceiptRecord(rec)) return "hash_mismatch";
  if (rec.run_id !== ctx.run_id) return "foreign_run";
  if (!ctx.missing.has(rec.sequence)) return "outside_declared_gap";
  return null;
}
function cleanlinessRejection(rec) {
  if (rec.observation_state !== "checked_clean" && rec.observation_state !== "not_applicable") {
    return "unclean_observation";
  }
  if (rec.disposition === "failed" || rec.disposition === "degraded") return "unclean_disposition";
  return null;
}
function vetRecoveries(offered, ctx) {
  const rejected = [];
  const reject = (rec, reason) => {
    const anyRec = rec;
    rejected.push({
      sequence: typeof anyRec?.sequence === "number" ? anyRec.sequence : 0,
      event_id: typeof anyRec?.event_id === "string" ? anyRec.event_id : "",
      reason
    });
  };
  const ordered = [...offered].sort(compareCandidates);
  let alive = [];
  for (const rec of ordered) {
    const reason = structuralRejection(rec, ctx);
    if (reason) reject(rec, reason);
    else alive.push(rec);
  }
  const journalSequences = new Set(ctx.journal.map((r) => r.sequence));
  const journalEventIds = new Set(ctx.journal.map((r) => r.event_id));
  const claimedSequences = new Set(journalSequences);
  const claimedEventIds = new Set(journalEventIds);
  let next = [];
  for (const rec of alive) {
    if (claimedSequences.has(rec.sequence)) {
      reject(rec, "duplicate_sequence");
      continue;
    }
    if (claimedEventIds.has(rec.event_id)) {
      reject(rec, "duplicate_event_id");
      continue;
    }
    claimedSequences.add(rec.sequence);
    claimedEventIds.add(rec.event_id);
    next.push(rec);
  }
  alive = next;
  const unclean = [];
  next = [];
  for (const rec of alive) {
    const reason = cleanlinessRejection(rec);
    if (reason) unclean.push({ rec, reason });
    else next.push(rec);
  }
  alive = next;
  const frame = /* @__PURE__ */ new Map();
  for (const r of ctx.journal) if (!frame.has(r.event_id)) frame.set(r.event_id, r.sequence);
  for (const r of alive) frame.set(r.event_id, r.sequence);
  const causalRejection = (rec) => {
    if (!rec.causation_id) return null;
    const causeSeq = frame.get(rec.causation_id);
    if (causeSeq === void 0) return "unknown_causation";
    if (causeSeq >= rec.sequence) return "cause_not_before_effect";
    return null;
  };
  for (; ; ) {
    let changed = false;
    next = [];
    for (const rec of alive) {
      const reason = causalRejection(rec);
      if (reason) {
        reject(rec, reason);
        frame.delete(rec.event_id);
        changed = true;
        continue;
      }
      next.push(rec);
    }
    alive = next;
    if (!changed) break;
  }
  for (const { rec, reason } of unclean) reject(rec, causalRejection(rec) ?? reason);
  rejected.sort((a, b) => a.sequence - b.sequence || (a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0) || (a.reason < b.reason ? -1 : a.reason > b.reason ? 1 : 0));
  return { accepted: alive, rejected };
}
function reconcileReceiptJournal(opts) {
  const io = opts.io ?? defaultJournalIo;
  if (opts.repair_checkpoint !== true) return reconcileWithin(opts, io, null, opts.journalPath, null);
  const acquired = acquireJournalAuthority(
    opts.journalPath,
    io,
    { lock_max_attempts: opts.lock_max_attempts, lock_wait_ms: opts.lock_wait_ms },
    "read",
    // The checkpoint this repair may MUTATE, named at acquisition so its own
    // directory is part of the domain when it is not the journal's (MH-06-R6-B3).
    opts.checkpointPath
  );
  if (!acquired.ok) {
    return reconcileWithin(
      opts,
      io,
      accessDenial(acquired.failure),
      acquired.identity?.path ?? opts.journalPath,
      null
    );
  }
  const authority = acquired.authority;
  try {
    return reconcileWithin(opts, io, null, authority.identity.path, authority);
  } finally {
    authority.release();
  }
}
function identityDenial(failure) {
  return {
    code: failure.code === "journal_identity_ambiguous" ? "repair_identity_ambiguous" : "repair_identity_unstable",
    message: failure.message
  };
}
function accessDenial(failure) {
  if (failure.code === "journal_lock_unavailable") return { code: "repair_lock_unavailable", message: failure.message };
  if (failure.code === "journal_lock_failed") return { code: "repair_lock_failed", message: failure.message };
  return identityDenial({ code: failure.code, message: failure.message });
}
function reconcileWithin(opts, io, denial, journalPath, authority) {
  const journalIo = authority !== null ? authority.bind(io) : io;
  const scan = scanReceiptJournal(journalPath, journalIo);
  const checkpointRead = readCheckpointState(opts.checkpointPath, io);
  const checkpoint_before = checkpointRead.checkpoint;
  const observed = new Set(scan.records.map((r) => r.sequence));
  const expectedMax = Math.max(opts.producerCheckpoint.last_sequence, scan.last_sequence);
  const missing = [];
  for (let s = 1; s <= expectedMax; s += 1) if (!observed.has(s)) missing.push(s);
  const gapRuns = toRuns(missing);
  const missingSet = new Set(missing);
  const { accepted: acceptedRecoveries, rejected: rejected_recoveries } = vetRecoveries(opts.recovered ?? [], {
    run_id: opts.run_id,
    missing: missingSet,
    journal: scan.records
  });
  const claimed = new Set(acceptedRecoveries.map((r) => r.sequence));
  const recovered_sequences = acceptedRecoveries.map((r) => r.sequence).sort((a, b) => a - b);
  const unresolved_sequences = missing.filter((s) => !claimed.has(s));
  const gaps = gapRuns.map((run) => {
    let recovered = true;
    for (let s = run.from; s <= run.to; s += 1) if (!claimed.has(s)) recovered = false;
    return {
      from: run.from,
      to: run.to,
      recovered,
      observation_state: recovered ? "checked_clean" : "not_observed"
    };
  });
  const merged = [...scan.records, ...acceptedRecoveries].sort((a, b) => a.sequence - b.sequence);
  const mergedAnalysis = analyzeReceiptRecords(merged);
  const byOperation = /* @__PURE__ */ new Map();
  for (const r of merged) {
    const list = byOperation.get(r.operation_id);
    if (list) list.push(r);
    else byOperation.set(r.operation_id, [r]);
  }
  const byEventId = /* @__PURE__ */ new Map();
  for (const r of merged) {
    const list = byEventId.get(r.event_id);
    if (list) list.push(r);
    else byEventId.set(r.event_id, [r]);
  }
  const event_identity_conflicts = [];
  for (const [event_id, group] of byEventId) {
    if (group.length < 2) continue;
    event_identity_conflicts.push({
      event_id,
      sequences: group.map((r) => r.sequence),
      operation_ids: [...new Set(group.map((r) => r.operation_id))]
    });
  }
  const duplicates = [];
  const conflicts = [];
  for (const [operation_id, group] of byOperation) {
    if (group.length < 2) continue;
    const hashes = group.map(payloadHash);
    const allEqual = hashes.every((h) => h === hashes[0]);
    if (allEqual) {
      duplicates.push({
        operation_id,
        event_ids: group.map((r) => r.event_id),
        authoritative_event_id: group[0].event_id,
        // lowest sequence is authoritative
        payload_hash: hashes[0],
        effects_applied: 1
      });
    } else {
      conflicts.push({
        operation_id,
        event_ids: group.map((r) => r.event_id),
        payload_hashes: hashes,
        reason: "payload_hash_mismatch"
      });
    }
  }
  const mergedLast = highest(merged);
  const checkpoint_after = {
    schema_version: "guild.receipt_checkpoint.v1",
    run_id: opts.run_id,
    last_sequence: mergedLast?.sequence ?? 0,
    last_event_id: mergedLast?.event_id ?? null,
    record_count: merged.length,
    updated_at: mergedLast?.recorded_at ?? opts.reconciled_at,
    contract_version: RECEIPT_CONTRACT_VERSION
  };
  const checkpoint_disagreements = [
    ...compareCheckpointToJournal(checkpointRead, scan, opts.run_id)
  ];
  const journalLast = highest(scan.records);
  if (checkpointRead.state === "absent" && scan.record_count === 0 && (opts.producerCheckpoint.record_count > 0 || opts.producerCheckpoint.last_sequence > 0)) {
    checkpoint_disagreements.push({
      code: "checkpoint_missing",
      expected: opts.producerCheckpoint.last_sequence,
      actual: null
    });
  }
  if (opts.producerCheckpoint.last_sequence !== checkpoint_after.last_sequence) {
    checkpoint_disagreements.push({
      code: "producer_sequence_mismatch",
      expected: checkpoint_after.last_sequence,
      actual: opts.producerCheckpoint.last_sequence
    });
  }
  if (opts.producerCheckpoint.record_count !== checkpoint_after.record_count) {
    checkpoint_disagreements.push({
      code: "producer_count_mismatch",
      expected: checkpoint_after.record_count,
      actual: opts.producerCheckpoint.record_count
    });
  }
  const foreignRun = mergedAnalysis.run_ids.find((id2) => id2 !== opts.run_id);
  if (foreignRun !== void 0) {
    checkpoint_disagreements.push({
      code: "merged_run_identity_mismatch",
      expected: opts.run_id,
      actual: foreignRun
    });
  }
  for (const conflict of event_identity_conflicts) {
    checkpoint_disagreements.push({
      code: "merged_event_identity_conflict",
      expected: conflict.event_id,
      actual: conflict.sequences.join(",")
    });
  }
  const tailDamaged = scan.integrity === "truncated_tail" || scan.integrity === "corrupt" || scan.integrity === "order_violation" || scan.integrity === "lineage_violation";
  const invalidRecovery = rejected_recoveries.some((r) => INVALID_RECOVERY_REASONS.has(r.reason));
  const hardFailure = conflicts.length > 0 || invalidRecovery || event_identity_conflicts.length > 0;
  const mergedIncoherent = mergedAnalysis.structural_integrity !== "intact";
  const observationUnclean = mergedAnalysis.observation_state !== "checked_clean";
  const checkpoint_repair = {
    requested: opts.repair_checkpoint === true,
    attempted: false,
    persisted: false,
    verified: false,
    residual_disagreements: [],
    failure: null
  };
  const lostAuthority = checkpoint_repair.requested && !denial && authority !== null ? authority.verify("before the checkpoint repair") : null;
  if (checkpoint_repair.requested && (denial || lostAuthority)) {
    const refusal = denial ?? identityDenial(lostAuthority);
    checkpoint_repair.failure = { code: refusal.code, message: refusal.message };
  } else if (checkpoint_repair.requested) {
    const blockers = [];
    if (hardFailure) blockers.push("conflicting or invalid records");
    if (unresolved_sequences.length > 0) blockers.push(`unresolved sequences ${unresolved_sequences.join(",")}`);
    if (tailDamaged) blockers.push(`journal integrity is "${scan.integrity}"`);
    if (mergedIncoherent) blockers.push(`merged lineage is "${mergedAnalysis.structural_integrity}"`);
    if (observationUnclean) blockers.push(`merged observation state is "${mergedAnalysis.observation_state}"`);
    if (foreignRun !== void 0) {
      blockers.push(`journal belongs to run "${foreignRun}", not "${opts.run_id}"`);
    }
    if (acceptedRecoveries.length > 0) {
      blockers.push(
        `${acceptedRecoveries.length} recovered record(s) are not durable in the journal \u2014 the checkpoint may only describe durable content`
      );
    }
    if (opts.producerCheckpoint.last_sequence !== checkpoint_after.last_sequence || opts.producerCheckpoint.record_count !== checkpoint_after.record_count) {
      blockers.push("producer checkpoint does not describe the merged view");
    }
    const stillHeldToWrite = blockers.length === 0 && authority !== null ? authority.verify("before the repair write") : null;
    if (blockers.length > 0) {
      checkpoint_repair.failure = {
        code: "repair_not_permitted",
        message: `checkpoint repair refused: ${blockers.join("; ")}`
      };
    } else if (stillHeldToWrite) {
      checkpoint_repair.failure = identityDenial(stillHeldToWrite);
    } else {
      checkpoint_repair.attempted = true;
      try {
        journalIo.writeCheckpoint(opts.checkpointPath, `${JSON.stringify(checkpoint_after, null, 2)}
`);
        checkpoint_repair.persisted = true;
      } catch (err) {
        if (err instanceof JournalAuthorityDetachedError) {
          checkpoint_repair.attempted = false;
          checkpoint_repair.failure = identityDenial(err.failure);
        } else {
          checkpoint_repair.failure = {
            code: "repair_write_failed",
            message: err instanceof Error ? err.message : String(err)
          };
        }
      }
      if (checkpoint_repair.persisted) {
        const currentScan = scanReceiptJournal(journalPath, journalIo);
        const reread = readCheckpointState(opts.checkpointPath, io);
        const identical = reread.checkpoint !== null && checkpointsIdentical(reread.checkpoint, checkpoint_after);
        checkpoint_repair.residual_disagreements = compareCheckpointToJournal(reread, currentScan, opts.run_id);
        const stillHeld = authority !== null ? authority.verify("before the repair is reported verified") : null;
        checkpoint_repair.verified = identical && checkpoint_repair.residual_disagreements.length === 0 && stillHeld === null;
        if (!checkpoint_repair.verified) {
          checkpoint_repair.failure = stillHeld ? identityDenial(stillHeld) : {
            code: "repair_verify_failed",
            message: identical ? `checkpoint was written but still disagrees with the journal: ${checkpoint_repair.residual_disagreements.map((d) => d.code).join(", ")}` : "checkpoint on disk does not match the reconciled checkpoint after write"
          };
        }
      }
    }
  }
  const repairAccessDenied = checkpoint_repair.requested && checkpoint_repair.failure !== null && REPAIR_ACCESS_DENIALS.has(checkpoint_repair.failure.code);
  const repairFailed = (checkpoint_repair.attempted || repairAccessDenied) && !checkpoint_repair.verified;
  const checkpointUnresolved = checkpoint_disagreements.length > 0 && !checkpoint_repair.verified;
  let disposition = "succeeded";
  if (hardFailure || mergedIncoherent || repairFailed) disposition = "failed";
  else if (gaps.length > 0 || tailDamaged || observationUnclean || checkpointUnresolved) {
    disposition = "degraded";
  }
  const blocks_clean_close = hardFailure || mergedIncoherent || repairFailed || rejected_recoveries.length > 0 || unresolved_sequences.length > 0 || tailDamaged || observationUnclean || checkpointUnresolved;
  return {
    schema_version: "guild.reconciliation_outcome.v1",
    type: "guild.reconciliation_outcome.v1",
    disposition,
    run_id: opts.run_id,
    journal_integrity: scan.integrity,
    journal_observation_state: scan.observation_state,
    merged_observation_state: mergedAnalysis.observation_state,
    merged_integrity: mergedAnalysis.structural_integrity,
    gaps,
    recovered_sequences,
    unresolved_sequences,
    rejected_recoveries,
    duplicates,
    conflicts,
    event_identity_conflicts,
    authoritative_effect_count: byOperation.size,
    reconciled_order: merged.map((r) => ({ sequence: r.sequence, event_id: r.event_id })),
    checkpoint_before,
    checkpoint_before_state: checkpointRead.state,
    checkpoint_after,
    checkpoint_disagreements,
    checkpoint_repair,
    blocks_clean_close,
    contract_version: RECEIPT_CONTRACT_VERSION,
    reconciled_at: opts.reconciled_at
  };
}

// src/domains/telemetry/trace/debug-bundle.ts
var fs14 = __toESM(require("node:fs"));
var crypto6 = __toESM(require("node:crypto"));
var DEBUG_BUNDLE_SECTION_KINDS = Object.freeze([
  "capability_snapshot",
  "normalized_event",
  "policy_decision",
  "transport_attempt",
  "artifact",
  "conformance"
]);
var PROSE_MEDIA_TYPES = /* @__PURE__ */ new Set([
  "text/html",
  "text/markdown",
  "text/x-markdown",
  "text/plain",
  "application/xhtml+xml"
]);
var PROSE_EXTENSIONS = [".html", ".htm", ".xhtml", ".md", ".markdown", ".txt"];
var MACHINE_MEDIA_TYPES = /* @__PURE__ */ new Set([
  "application/json",
  "application/jsonl",
  "application/x-ndjson",
  "application/schema+json"
]);
var JSON_LINES_MEDIA_TYPES = /* @__PURE__ */ new Set(["application/jsonl", "application/x-ndjson"]);
function normalizeMediaType(mediaType) {
  return mediaType.toLowerCase().trim();
}
function isProse(ref, mediaType) {
  if (PROSE_MEDIA_TYPES.has(normalizeMediaType(mediaType))) return true;
  const lower = ref.toLowerCase();
  return PROSE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
function isMachineMediaType(mediaType) {
  const t = normalizeMediaType(mediaType);
  return MACHINE_MEDIA_TYPES.has(t) || /^application\/[a-z0-9][a-z0-9.\-_]*\+json$/.test(t);
}
var SHA256_REF = /^sha256:[0-9a-f]{64}$/;
function sha2563(bytes) {
  return `sha256:${crypto6.createHash("sha256").update(bytes).digest("hex")}`;
}
function isStructured(value) {
  return typeof value === "object" && value !== null;
}
function envelopeTypeTag(value) {
  const untyped = { tag: null, reason: "untyped" };
  if (!isStructured(value) || Array.isArray(value)) return untyped;
  const obj = value;
  const hasModern = Object.prototype.hasOwnProperty.call(obj, "schema_version");
  const hasLegacy = Object.prototype.hasOwnProperty.call(obj, "type");
  if (hasModern && hasLegacy) {
    if (typeof obj.schema_version !== "string" || typeof obj.type !== "string") return untyped;
    if (obj.schema_version.trim() !== obj.type.trim()) return { tag: null, reason: "tag_conflict" };
  }
  const tag = obj.schema_version ?? obj.type;
  if (typeof tag !== "string" || tag.trim().length === 0) return untyped;
  if (!Object.keys(obj).some((k) => k !== "schema_version" && k !== "type")) return untyped;
  return { tag: tag.trim(), reason: null };
}
function envelopeTypeTags(bytes, mediaType) {
  const untyped = { tags: null, reason: "untyped" };
  let text;
  try {
    text = bytes.toString("utf8");
  } catch {
    return untyped;
  }
  const values = [];
  if (JSON_LINES_MEDIA_TYPES.has(normalizeMediaType(mediaType))) {
    const lines = text.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length === 0) return untyped;
    for (const line of lines) {
      try {
        values.push(JSON.parse(line));
      } catch {
        return untyped;
      }
    }
  } else {
    try {
      values.push(JSON.parse(text));
    } catch {
      return untyped;
    }
  }
  const tags = [];
  for (const value of values) {
    const named = envelopeTypeTag(value);
    if (named.tag === null) return { tags: null, reason: named.reason };
    if (!tags.includes(named.tag)) tags.push(named.tag);
  }
  return { tags, reason: null };
}
function parsesAsDeclaredMachineFormat(bytes, mediaType) {
  let text;
  try {
    text = bytes.toString("utf8");
  } catch {
    return false;
  }
  if (JSON_LINES_MEDIA_TYPES.has(normalizeMediaType(mediaType))) {
    const lines = text.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length === 0) return false;
    return lines.every((line) => {
      try {
        return isStructured(JSON.parse(line));
      } catch {
        return false;
      }
    });
  }
  try {
    return isStructured(JSON.parse(text));
  } catch {
    return false;
  }
}
var filesystemEvidenceResolver = {
  resolve(ref) {
    try {
      return { bytes: fs14.readFileSync(ref), media_type: null };
    } catch {
      return null;
    }
  }
};
function buildDebugBundle(opts) {
  const io = opts.io ?? defaultJournalIo;
  const evidence2 = opts.evidence ?? filesystemEvidenceResolver;
  const scan = scanReceiptJournal(opts.journalPath, io);
  const checkpointRead = readCheckpointState(opts.checkpointPath, io);
  const checkpoint = checkpointRead.checkpoint;
  const checkpoint_disagreements = compareCheckpointToJournal(checkpointRead, scan, opts.run_id);
  const knownScenarios = new Set(opts.registry?.scenarios ?? []);
  const knownRules = new Set(opts.registry?.rules ?? []);
  const knownEvidenceTypes = new Map(
    DEBUG_BUNDLE_SECTION_KINDS.map((kind) => [kind, new Set(opts.registry?.evidence_types?.[kind] ?? [])])
  );
  const notApplicable = /* @__PURE__ */ new Map();
  const rejected_not_applicable = [];
  for (const d of opts.not_applicable ?? []) {
    const rule_id = typeof d?.rule_id === "string" ? d.rule_id : "";
    const rule = typeof d?.rule === "string" ? d.rule : "";
    if (!DEBUG_BUNDLE_SECTION_KINDS.includes(d?.kind)) {
      rejected_not_applicable.push({ kind: String(d?.kind), rule_id, reason: "unknown_kind" });
      continue;
    }
    if (rule.trim().length === 0) {
      rejected_not_applicable.push({ kind: d.kind, rule_id, reason: "empty_rule" });
      continue;
    }
    if (!knownRules.has(rule_id)) {
      rejected_not_applicable.push({ kind: d.kind, rule_id, reason: "unknown_rule" });
      continue;
    }
    notApplicable.set(d.kind, { rule, rule_id });
  }
  const accepted = /* @__PURE__ */ new Map();
  for (const kind of DEBUG_BUNDLE_SECTION_KINDS) accepted.set(kind, []);
  const rejected_links = [];
  for (const link of opts.links) {
    const reject = (reason) => {
      rejected_links.push({ kind: String(link.kind), ref: link.ref, reason });
    };
    if (!DEBUG_BUNDLE_SECTION_KINDS.includes(link.kind)) {
      reject("unknown_kind");
      continue;
    }
    if (isProse(link.ref, link.media_type)) {
      reject("prose_media_type");
      continue;
    }
    if (!isMachineMediaType(link.media_type)) {
      reject("non_machine_media_type");
      continue;
    }
    if (!SHA256_REF.test(link.hash)) {
      reject("malformed_hash");
      continue;
    }
    if (link.bound_by.run_id !== opts.run_id) {
      reject("foreign_run_binding");
      continue;
    }
    const receipt = scan.records.find(
      (r) => r.run_id === link.bound_by.run_id && r.operation_id === link.bound_by.operation_id && r.correlation_id === link.bound_by.correlation_id && r.sequence === link.bound_by.sequence
    );
    if (!receipt) {
      reject("unbound_operation");
      continue;
    }
    if (typeof link.bound_by.scenario_id !== "string" || link.bound_by.scenario_id.length === 0 || link.bound_by.scenario_id !== receipt.scenario_id) {
      reject("scenario_mismatch");
      continue;
    }
    if (!knownScenarios.has(link.bound_by.scenario_id)) {
      reject("scenario_unknown");
      continue;
    }
    if (receipt.disposition !== "succeeded" || receipt.observation_state !== "checked_clean") {
      reject("unclean_receipt");
      continue;
    }
    const resolved = evidence2.resolve(link.ref);
    if (!resolved) {
      reject("evidence_unresolved");
      continue;
    }
    if (resolved.media_type !== null && normalizeMediaType(resolved.media_type) !== normalizeMediaType(link.media_type)) {
      reject("media_type_mismatch");
      continue;
    }
    if (sha2563(resolved.bytes) !== link.hash.toLowerCase()) {
      reject("evidence_hash_mismatch");
      continue;
    }
    if (!parsesAsDeclaredMachineFormat(resolved.bytes, link.media_type)) {
      reject("evidence_not_machine_parsable");
      continue;
    }
    const declaredTypes = envelopeTypeTags(resolved.bytes, link.media_type);
    if (declaredTypes.tags === null) {
      reject(declaredTypes.reason === "tag_conflict" ? "evidence_type_tag_conflict" : "evidence_not_typed_envelope");
      continue;
    }
    const sectionTypes = knownEvidenceTypes.get(link.kind);
    if (sectionTypes.size === 0 || declaredTypes.tags.some((t) => !sectionTypes.has(t))) {
      reject("evidence_type_unknown");
      continue;
    }
    accepted.get(link.kind).push({
      ...link,
      resolves_to_receipt: receipt.event_id,
      evidence_bytes: resolved.bytes.length,
      content_hash_verified: true
    });
  }
  const sections = {};
  const unlinked_kinds = [];
  const durableBoundaryUnknown = checkpointRead.state !== "present" || checkpoint_disagreements.length > 0;
  for (const kind of DEBUG_BUNDLE_SECTION_KINDS) {
    const links = accepted.get(kind);
    const na = notApplicable.get(kind) ?? null;
    let observation_state;
    if (na !== null) observation_state = "not_applicable";
    else if (links.length === 0) observation_state = "not_observed";
    else observation_state = scan.blocks_clean_close || durableBoundaryUnknown ? "not_observed" : "checked_clean";
    if (links.length === 0 && na === null) unlinked_kinds.push(kind);
    sections[kind] = {
      links,
      observation_state,
      not_applicable_rule: na?.rule ?? null,
      not_applicable_rule_id: na?.rule_id ?? null
    };
  }
  return {
    schema_version: "guild.debug_bundle.v1",
    run_id: opts.run_id,
    generated_at: opts.generated_at,
    contract_version: RECEIPT_CONTRACT_VERSION,
    versions: opts.versions,
    receipt_journal: {
      integrity: scan.integrity,
      observation_state: scan.observation_state,
      last_sequence: scan.last_sequence,
      record_count: scan.record_count,
      blocks_clean_close: scan.blocks_clean_close,
      checkpoint,
      checkpoint_state: checkpointRead.state,
      checkpoint_disagreements
    },
    sections,
    // A bundle is complete only when every section is closed by evidence or a
    // rule-bound declaration, the journal does not block a clean close, and the
    // durable boundary is actually known.
    complete: unlinked_kinds.length === 0 && !scan.blocks_clean_close && !durableBoundaryUnknown,
    unlinked_kinds,
    rejected_links,
    rejected_not_applicable
  };
}

// src/domains/telemetry/capture/receipt-journal-conformance-evaluator.ts
var fs15 = __toESM(require("node:fs"));
var path18 = __toESM(require("node:path"));
var OUTCOME_ENVELOPE_SCHEMA = "guild.runtime.contracts.v1";
var OUTCOME_CONTRACT_VERSION = 1;
function freezeDeep(value) {
  const seen = /* @__PURE__ */ new Set();
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    if (seen.has(node)) return;
    seen.add(node);
    Object.freeze(node);
    for (const key of Object.keys(node)) {
      walk(node[key]);
    }
  };
  walk(value);
  return value;
}
function evaluationOutcome(input) {
  const reason = input.reason_code === void 0 ? null : input.reason_code;
  if (input.disposition === "succeeded" && reason !== null) {
    throw new Error('MH-06 evaluator: disposition "succeeded" must not carry a reason code');
  }
  if (input.disposition !== "succeeded" && reason === null) {
    throw new Error(`MH-06 evaluator: disposition "${input.disposition}" requires a reason code`);
  }
  return freezeDeep({
    schema_version: OUTCOME_ENVELOPE_SCHEMA,
    type: input.type,
    disposition: input.disposition,
    reason_code: reason,
    assertions: [...input.assertions],
    binding: { contract_version: OUTCOME_CONTRACT_VERSION },
    facts: { ...input.facts }
  });
}
var MH06_SUITE_ID = "guild.conformance_scenarios.v1";
var MH06_SUITE_VERSION = "1.0.0";
var MH06_OWNER_KEY = "W1/MH-06";
var MH06_PACKET_SCHEMA = "guild.conformance_owner_packet.v1";
var MH06_SCENARIO_IDS = Object.freeze([
  "MHRC-RCT-001",
  "MHRC-RCT-002",
  "MHRC-RCT-003",
  "MHRC-RCT-004",
  "MHRC-RCT-005"
]);
var MH06_CATEGORY = "receipt_integrity";
var MH06_EVIDENCE_PROFILE = "E-RECEIPT";
var MH06_EXPECTED_OUTCOMES = Object.freeze({
  "MHRC-RCT-001": { type: "guild.receipt_outcome.v1", disposition: "succeeded", reason_code: null },
  "MHRC-RCT-002": { type: "guild.receipt_outcome.v1", disposition: "failed", reason_code: "execution_failed" },
  "MHRC-RCT-003": {
    type: "guild.receipt_outcome.v1",
    disposition: "failed",
    reason_code: "required_observation_failed"
  },
  "MHRC-RCT-004": {
    type: "guild.reconciliation_outcome.v1",
    disposition: "degraded",
    reason_code: "required_observation_missing"
  },
  "MHRC-RCT-005": { type: "guild.reconciliation_outcome.v1", disposition: "succeeded", reason_code: null }
});
var SCENARIO_RESULT_MISMATCH = "scenario_result_mismatch";
var EVIDENCE_FRESHNESS_VERDICTS = Object.freeze(["fresh", "stale", "unknown"]);
var EVIDENCE_IDENTITY_FIELDS = Object.freeze([
  "source_commit",
  "package_hash",
  "runtime_version",
  "adapter_version",
  "host_id",
  "host_version",
  "platform",
  "contract_version",
  "scenario_suite_id",
  "scenario_suite_version",
  "release_id"
]);
var MH06_WAVE_OWNER = Object.freeze({ wave_id: "W1", work_item_id: "MH-06", key: MH06_OWNER_KEY });
function defineScenario(stableId2, title, eventName, preconditions, outcomeAssertions, evidenceAssertions) {
  const expected = MH06_EXPECTED_OUTCOMES[stableId2];
  return {
    stable_id: stableId2,
    category: MH06_CATEGORY,
    title,
    preconditions: [...preconditions],
    action_event: { name: eventName, input: {} },
    expected_typed_outcome: {
      type: expected.type,
      disposition: expected.disposition,
      assertions: [...outcomeAssertions]
    },
    evidence_requirements: [{ profile: MH06_EVIDENCE_PROFILE, assertions: [...evidenceAssertions] }],
    implementation_wave_owner: MH06_WAVE_OWNER
  };
}
var MH06_SCENARIOS = Object.freeze(freezeDeep([
  defineScenario(
    "MHRC-RCT-001",
    "Receipt journal preserves total logical order",
    "receipt.append",
    [
      "one run emits multiple operations",
      "each operation has stable operation and correlation ids",
      "the journal starts from a known checkpoint"
    ],
    [
      "every durable append takes a unique, strictly increasing sequence",
      "cause precedes effect in the recovered logical order",
      "a writer without exclusive access claims no sequence at all"
    ],
    ["every observation is bound to the durable journal entry it was taken from"]
  ),
  defineScenario(
    "MHRC-RCT-002",
    "Interrupted append never produces a valid partial receipt",
    "receipt.append",
    ["a prior valid journal checkpoint exists", "receipt persistence is interrupted before atomic replacement"],
    [
      "an interrupted append reports no durable evidence and no sequence",
      "the torn bytes are rejected, never parsed into a record",
      "the checkpoint still describes exactly the prior durable state"
    ],
    ["the rejected line and the surviving checkpoint are both cited"]
  ),
  defineScenario(
    "MHRC-RCT-003",
    "Observation loss is explicit",
    "receipt.append",
    ["a required event source becomes unavailable", "the lifecycle decision depends on that observation"],
    [
      "an unobserved journal is never read as checked_clean",
      "the loss is durably recorded and blocks dependent completion",
      "the affected sequence range is bounded, not alluded to"
    ],
    ["the durable observation-failure record and its affected range are cited"]
  ),
  defineScenario(
    "MHRC-RCT-004",
    "Reconciliation detects and classifies sequence gaps",
    "receipt.reconcile",
    [
      "the journal and producer checkpoint disagree",
      "the expected sequence range is known",
      "operation identities are stable"
    ],
    [
      "every gap is bounded and classified recovered or unresolved",
      "a recovered entry keeps the identity it was offered under",
      "an unresolved gap blocks a clean close"
    ],
    ["the checkpoint pair either side of reconciliation is cited"]
  ),
  defineScenario(
    "MHRC-RCT-005",
    "Duplicate delivery is idempotent",
    "receipt.reconcile",
    ["the same operation receipt is delivered more than once", "operation id and payload hash are identical"],
    [
      "one operation id and payload hash stays one logical receipt with one effect",
      "the dedup cites the operation id and the payload hash it grouped on",
      "the same id carrying a different payload is a conflict, never a duplicate"
    ],
    ["the duplicate group and the payload-mismatch probe are both cited"]
  )
]));
var MH06_PRODUCTION_JOURNAL = Object.freeze({
  get appendReceipt() {
    return appendReceipt;
  },
  get scanReceiptJournal() {
    return scanReceiptJournal;
  },
  get reconcileReceiptJournal() {
    return reconcileReceiptJournal;
  },
  get sealReceiptRecord() {
    return sealReceiptRecord;
  },
  get readCheckpointState() {
    return readCheckpointState;
  },
  get journalLockPath() {
    return journalLockPath;
  },
  get acquireJournalLock() {
    return acquireJournalLock;
  },
  get releaseJournalLock() {
    return releaseJournalLock;
  },
  get defaultJournalIo() {
    return defaultJournalIo;
  }
});
var MH06_REFUSAL_CONTROLS = Object.freeze({
  callerSuppliedIds: "caller_supplied_scenario_ids",
  callerSuppliedResults: "caller_supplied_results",
  identityIncomplete: "evidence_identity_incomplete",
  evidenceBindingMissing: "evidence_binding_missing",
  journalRootUnusable: "journal_root_unusable"
});
var MH06_SOURCE_VERSION = "guild.mh06.receipt-conformance.v1";
var PROBE_RECORDED_AT = "2026-01-01T00:00:00.000Z";
var PROBE_RECONCILED_AT = "2026-01-01T00:00:05.000Z";
var PROBE_WORKSPACE_PREFIX = "mh06-eval-";
var TORN_APPEND_CUT_BYTES = 40;
var PROBE_DIRS = Object.freeze({
  "MHRC-RCT-001": "rct001",
  "MHRC-RCT-002": "rct002",
  "MHRC-RCT-003": "rct003",
  "MHRC-RCT-004": "rct004",
  "MHRC-RCT-005": "rct005"
});
var JOURNAL_LEAF = "journal-lines";
var CHECKPOINT_LEAF = "checkpoint-state";
var CHECKPOINT_SCHEMA = "guild.receipt_checkpoint.v1";
function makeProbePaths(parent, name) {
  const dir = path18.join(parent, name);
  fs15.mkdirSync(dir, { recursive: true });
  return { dir, journal: path18.join(dir, JOURNAL_LEAF), checkpoint: path18.join(dir, CHECKPOINT_LEAF) };
}
function probeInput(identity, runId, over) {
  const base = makeReceiptInput({
    run_id: runId,
    operation_id: "op-1",
    correlation_id: "corr-op-1",
    event_id: "evt-1",
    event_name: "receipt.append",
    outcome_type: "guild.receipt_outcome.v1",
    disposition: "succeeded",
    observation_state: "checked_clean",
    input_hash: `sha256:${"1".repeat(64)}`,
    output_hash: `sha256:${"2".repeat(64)}`,
    terminal: false,
    recorded_at: PROBE_RECORDED_AT,
    observed_at: PROBE_RECORDED_AT,
    versions: {
      host_id: identity.host_id,
      host_version: identity.host_version,
      runtime_version: identity.runtime_version,
      source_version: MH06_SOURCE_VERSION,
      contract_version: RECEIPT_CONTRACT_VERSION
    }
  });
  return { ...base, ...over };
}
function evidenceBindings(identity, runId, stableId2, record) {
  return {
    scenario_id: stableId2,
    run_id: runId,
    operation_id: record.operation_id,
    correlation_id: record.correlation_id,
    sequence: record.sequence,
    source_version: MH06_SOURCE_VERSION,
    runtime_version: identity.runtime_version,
    record_hash: record.record_hash
  };
}
function tornAppendIo(realIo, cutAfterBytes) {
  return {
    // Name every required method explicitly. Besides making the sabotage seam
    // honest under transpilers that do not preserve enumerable method
    // descriptors through object spread, this prevents a missing method from
    // surfacing later as an unrelated journal-authority failure.
    readAll: realIo.readAll,
    writeCheckpoint: realIo.writeCheckpoint,
    truncate: realIo.truncate,
    acquireLock: realIo.acquireLock,
    releaseLock: realIo.releaseLock,
    appendLine(journalPath, text, bound) {
      realIo.appendLine(journalPath, text.slice(0, cutAfterBytes), bound);
      throw new Error("receipt persistence was interrupted before the record was complete");
    }
  };
}
function layDownSealedJournal(port, paths, records, runId) {
  fs15.writeFileSync(paths.journal, `${records.map((record) => JSON.stringify(record)).join("\n")}
`, "utf8");
  const last = records[records.length - 1];
  const checkpoint = {};
  checkpoint["schema_version"] = CHECKPOINT_SCHEMA;
  checkpoint["run_id"] = runId;
  checkpoint["last_sequence"] = last.sequence;
  checkpoint["last_event_id"] = last.event_id;
  checkpoint["record_count"] = records.length;
  checkpoint["updated_at"] = last.recorded_at;
  checkpoint["contract_version"] = RECEIPT_CONTRACT_VERSION;
  fs15.writeFileSync(paths.checkpoint, `${JSON.stringify(checkpoint, null, 2)}
`, "utf8");
  const read = port.readCheckpointState(paths.checkpoint);
  if (read.state !== "present") {
    throw new Error(`the laid-down checkpoint reads "${read.state}" through the production reader`);
  }
}
function strictlyIncreasing(values) {
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] <= values[index - 1]) return false;
  }
  return true;
}
function allDistinct(values) {
  const seen = [];
  for (const value of values) {
    if (seen.indexOf(value) !== -1) return false;
    seen.push(value);
  }
  return true;
}
function probeAppendOrder(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-001"]);
  const appends = [1, 2, 3].map(
    (n) => port.appendReceipt(
      paths,
      probeInput(identity, runId, {
        scenario_id: "MHRC-RCT-001",
        operation_id: `op-${n}`,
        correlation_id: `corr-op-${n}`,
        event_id: `evt-${n}`,
        causation_id: n === 1 ? null : `evt-${n - 1}`
      })
    )
  );
  const lockPath2 = port.journalLockPath(paths);
  const lockFailure = port.acquireJournalLock(lockPath2, port.defaultJournalIo, {
    lock_max_attempts: 1,
    lock_wait_ms: 0
  });
  const contention = (() => {
    try {
      const attempted = port.appendReceipt(
        paths,
        probeInput(identity, runId, {
          scenario_id: "MHRC-RCT-001",
          operation_id: "op-4",
          correlation_id: "corr-op-4",
          event_id: "evt-4",
          causation_id: "evt-3"
        }),
        port.defaultJournalIo,
        { lock_max_attempts: 2, lock_wait_ms: 0 }
      );
      return { contended: attempted, underContention: port.scanReceiptJournal(paths.journal) };
    } finally {
      if (lockFailure === null) port.releaseJournalLock(lockPath2, port.defaultJournalIo);
    }
  })();
  const contended = contention.contended;
  const scan = port.scanReceiptJournal(paths.journal);
  const firstSequenceOf = {};
  for (const record of scan.records) {
    if (firstSequenceOf[record.event_id] === void 0) firstSequenceOf[record.event_id] = record.sequence;
  }
  const durable = appends.filter((outcome) => outcome.durable && outcome.record !== null);
  const sequences = durable.map((outcome) => outcome.sequence);
  const operations = durable.map((outcome) => outcome.operation_id);
  const causalOrder = scan.records.map((record) => ({
    event_id: record.event_id,
    sequence: record.sequence,
    causation_id: record.causation_id,
    cause_sequence: record.causation_id === null ? null : firstSequenceOf[record.causation_id] ?? null
  }));
  const last = durable.length === 0 ? null : durable[durable.length - 1];
  const lastRecord = last === null ? null : last.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-001", {
      operation_id: last === null ? "" : last.operation_id,
      correlation_id: lastRecord === null ? "" : lastRecord.correlation_id,
      sequence: last === null || last.sequence === null ? 0 : last.sequence,
      record_hash: lastRecord === null ? "" : lastRecord.record_hash
    }),
    lock_acquired_by_competitor: lockFailure === null,
    durable_sequences: [...sequences],
    durable_operation_ids: [...operations],
    causal_order: causalOrder,
    journal_integrity: scan.integrity,
    record_count: scan.record_count,
    last_sequence: scan.last_sequence,
    duplicate_sequences: [...scan.duplicate_sequences],
    regressing_sequences: [...scan.regressing_sequences],
    order_violations: scan.order_violations.length,
    split_lineages: [...scan.split_lineages],
    run_ids: [...scan.run_ids],
    contended_append: {
      disposition: contended.disposition,
      durable: contended.durable,
      sequence: contended.sequence,
      failure_code: contended.failure === null ? null : contended.failure.code
    },
    record_count_after_contention: contention.underContention.record_count
  };
  const satisfied = sequences.length >= 3 && sequences[0] === 1 && strictlyIncreasing(sequences) && allDistinct(operations) && scan.duplicate_sequences.length === 0 && scan.regressing_sequences.length === 0 && scan.order_violations.length === 0 && scan.integrity === "intact" && scan.split_lineages.length === 0 && scan.run_ids.length === 1 && lockFailure === null && contended.disposition !== "succeeded" && contended.durable === false && contended.sequence === null && contended.failure !== null && contention.underContention.record_count === scan.record_count && causalOrder.every(
    (entry) => entry.causation_id === null || entry.cause_sequence !== null && entry.cause_sequence < entry.sequence
  );
  return { satisfied, observed };
}
function probeInterruptedAppend(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-002"]);
  const prior = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-1",
      correlation_id: "corr-op-1",
      event_id: "evt-1"
    })
  );
  const interrupted = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-2",
      correlation_id: "corr-op-2",
      event_id: "evt-2",
      causation_id: "evt-1"
    }),
    tornAppendIo(port.defaultJournalIo, TORN_APPEND_CUT_BYTES)
  );
  const post = port.scanReceiptJournal(paths.journal);
  const checkpoint = port.readCheckpointState(paths.checkpoint);
  const subsequent = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-002",
      operation_id: "op-3",
      correlation_id: "corr-op-3",
      event_id: "evt-3"
    })
  );
  const priorRecord = prior.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-002", {
      operation_id: prior.operation_id,
      correlation_id: priorRecord === null ? "" : priorRecord.correlation_id,
      sequence: prior.sequence === null ? 0 : prior.sequence,
      record_hash: priorRecord === null ? "" : priorRecord.record_hash
    }),
    prior: { disposition: prior.disposition, durable: prior.durable, sequence: prior.sequence },
    interrupted: {
      disposition: interrupted.disposition,
      durable: interrupted.durable,
      sequence: interrupted.sequence,
      failure_code: interrupted.failure === null ? null : interrupted.failure.code,
      observation_state: interrupted.observation_state,
      blocks_dependent_completion: interrupted.blocks_dependent_completion
    },
    post_fault: {
      integrity: post.integrity,
      record_count: post.record_count,
      last_sequence: post.last_sequence,
      rejected: post.rejected.map((entry) => ({ line_number: entry.line_number, reason: entry.reason })),
      observation_state: post.observation_state,
      blocks_clean_close: post.blocks_clean_close
    },
    checkpoint_after_fault: {
      state: checkpoint.state,
      last_sequence: checkpoint.checkpoint === null ? null : checkpoint.checkpoint.last_sequence,
      record_count: checkpoint.checkpoint === null ? null : checkpoint.checkpoint.record_count,
      last_event_id: checkpoint.checkpoint === null ? null : checkpoint.checkpoint.last_event_id
    },
    subsequent_append: {
      disposition: subsequent.disposition,
      durable: subsequent.durable,
      failure_code: subsequent.failure === null ? null : subsequent.failure.code
    }
  };
  const satisfied = prior.durable === true && interrupted.disposition !== "succeeded" && interrupted.durable === false && interrupted.sequence === null && interrupted.failure !== null && post.record_count === 1 && post.last_sequence === prior.sequence && post.rejected.length >= 1 && post.integrity !== "intact" && post.blocks_clean_close === true && checkpoint.state === "present" && checkpoint.checkpoint !== null && checkpoint.checkpoint.last_sequence === prior.sequence && checkpoint.checkpoint.record_count === 1 && subsequent.disposition !== "succeeded" && subsequent.durable === false;
  return { satisfied, observed };
}
function probeObservationLoss(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-003"]);
  const absent = port.scanReceiptJournal(paths.journal);
  const recorded = port.appendReceipt(
    paths,
    probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-003",
      operation_id: "op-observation-loss",
      correlation_id: "corr-op-observation-loss",
      event_id: "evt-observation-loss",
      disposition: "failed",
      observation_state: "observation_failed",
      affected_event_range: { from: 2, to: 4 },
      output_hash: null,
      observed_at: null
    })
  );
  const post = port.scanReceiptJournal(paths.journal);
  const record = recorded.record;
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-003", {
      operation_id: recorded.operation_id,
      correlation_id: record === null ? "" : record.correlation_id,
      sequence: recorded.sequence === null ? 0 : recorded.sequence,
      record_hash: record === null ? "" : record.record_hash
    }),
    absent_journal: {
      integrity: absent.integrity,
      observation_state: absent.observation_state,
      blocks_clean_close: absent.blocks_clean_close,
      record_count: absent.record_count
    },
    recorded: {
      disposition: recorded.disposition,
      durable: recorded.durable,
      observation_state: recorded.observation_state,
      blocks_dependent_completion: recorded.blocks_dependent_completion,
      affected_event_range: record === null ? null : record.affected_event_range
    },
    post: {
      integrity: post.integrity,
      observation_state: post.observation_state,
      blocks_clean_close: post.blocks_clean_close,
      record_count: post.record_count
    }
  };
  const range = record === null ? null : record.affected_event_range;
  const satisfied = absent.observation_state === "not_observed" && absent.blocks_clean_close === true && recorded.durable === true && recorded.disposition !== "succeeded" && recorded.observation_state === "observation_failed" && recorded.blocks_dependent_completion === true && range !== null && Number.isInteger(range.from) && Number.isInteger(range.to) && range.from >= 1 && range.from <= range.to && post.observation_state === "observation_failed" && post.blocks_clean_close === true;
  return { satisfied, observed };
}
function probeSequenceGaps(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-004"]);
  const seal = (sequence) => port.sealReceiptRecord({
    ...probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-004",
      operation_id: `op-${sequence}`,
      correlation_id: `corr-op-${sequence}`,
      event_id: `evt-${sequence}`
    }),
    sequence
  });
  layDownSealedJournal(port, paths, [seal(1), seal(3), seal(5)], runId);
  const offered = seal(2);
  const out = port.reconcileReceiptJournal({
    journalPath: paths.journal,
    checkpointPath: paths.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 5, record_count: 5 },
    reconciled_at: PROBE_RECONCILED_AT,
    recovered: [offered]
  });
  const placed = out.reconciled_order.find((entry) => entry.sequence === offered.sequence);
  const offeredIdentity = {
    sequence: offered.sequence,
    event_id: offered.event_id,
    operation_id: offered.operation_id,
    correlation_id: offered.correlation_id
  };
  const recoveredIdentity = placed === void 0 ? null : {
    sequence: placed.sequence,
    event_id: placed.event_id,
    operation_id: placed.event_id === offered.event_id ? offered.operation_id : null,
    correlation_id: placed.event_id === offered.event_id ? offered.correlation_id : null
  };
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-004", {
      operation_id: offered.operation_id,
      correlation_id: offered.correlation_id,
      sequence: offered.sequence,
      record_hash: offered.record_hash
    }),
    disposition: out.disposition,
    gaps: out.gaps.map((gap) => ({
      from: gap.from,
      to: gap.to,
      recovered: gap.recovered,
      observation_state: gap.observation_state
    })),
    recovered_sequences: [...out.recovered_sequences],
    unresolved_sequences: [...out.unresolved_sequences],
    rejected_recoveries: out.rejected_recoveries.map((entry) => ({
      sequence: entry.sequence,
      event_id: entry.event_id,
      reason: entry.reason
    })),
    reconciled_order: out.reconciled_order.map((entry) => ({ sequence: entry.sequence, event_id: entry.event_id })),
    offered_identity: offeredIdentity,
    recovered_identity: recoveredIdentity,
    checkpoint_before: {
      state: out.checkpoint_before_state,
      last_sequence: out.checkpoint_before === null ? null : out.checkpoint_before.last_sequence,
      record_count: out.checkpoint_before === null ? null : out.checkpoint_before.record_count,
      last_event_id: out.checkpoint_before === null ? null : out.checkpoint_before.last_event_id
    },
    checkpoint_after: {
      last_sequence: out.checkpoint_after.last_sequence,
      record_count: out.checkpoint_after.record_count,
      last_event_id: out.checkpoint_after.last_event_id
    },
    checkpoint_disagreements: out.checkpoint_disagreements.map((entry) => ({
      code: entry.code,
      expected: entry.expected,
      actual: entry.actual
    })),
    blocks_clean_close: out.blocks_clean_close,
    merged_observation_state: out.merged_observation_state,
    merged_integrity: out.merged_integrity
  };
  const inGap = (sequence, recovered) => out.gaps.some((gap) => gap.recovered === recovered && sequence >= gap.from && sequence <= gap.to);
  const satisfied = out.disposition === "degraded" && out.gaps.length >= 1 && out.gaps.every((gap) => Number.isInteger(gap.from) && Number.isInteger(gap.to) && gap.from <= gap.to) && out.gaps.every((gap) => gap.recovered === true || gap.observation_state === "not_observed") && out.recovered_sequences.length >= 1 && out.unresolved_sequences.length >= 1 && out.recovered_sequences.every((sequence) => out.unresolved_sequences.indexOf(sequence) === -1) && out.recovered_sequences.every((sequence) => inGap(sequence, true)) && out.unresolved_sequences.every((sequence) => inGap(sequence, false)) && out.rejected_recoveries.length === 0 && strictlyIncreasing(out.reconciled_order.map((entry) => entry.sequence)) && out.recovered_sequences.every(
    (sequence) => out.reconciled_order.some((entry) => entry.sequence === sequence)
  ) && recoveredIdentity !== null && recoveredIdentity.event_id === offeredIdentity.event_id && recoveredIdentity.sequence === offeredIdentity.sequence && recoveredIdentity.operation_id === offeredIdentity.operation_id && recoveredIdentity.correlation_id === offeredIdentity.correlation_id && out.checkpoint_before_state === "present" && out.checkpoint_before !== null && out.checkpoint_after.record_count > out.checkpoint_before.record_count && out.blocks_clean_close === true;
  return { satisfied, observed };
}
function probeDuplicateDelivery(port, workspace, identity, runId) {
  const paths = makeProbePaths(workspace, PROBE_DIRS["MHRC-RCT-005"]);
  const seal = (sequence, eventId, over = {}) => port.sealReceiptRecord({
    ...probeInput(identity, runId, {
      scenario_id: "MHRC-RCT-005",
      operation_id: "op-duplicated",
      correlation_id: "corr-op-duplicated",
      event_id: eventId,
      ...over
    }),
    sequence
  });
  const first = seal(1, "evt-delivery-a");
  const second = seal(2, "evt-delivery-b");
  layDownSealedJournal(port, paths, [first, second], runId);
  const out = port.reconcileReceiptJournal({
    journalPath: paths.journal,
    checkpointPath: paths.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 2, record_count: 2 },
    reconciled_at: PROBE_RECONCILED_AT
  });
  const mismatchPaths = makeProbePaths(paths.dir, "payload-mismatch");
  const conflicting = seal(2, "evt-delivery-c", { input_hash: `sha256:${"3".repeat(64)}` });
  layDownSealedJournal(port, mismatchPaths, [first, conflicting], runId);
  const mismatch = port.reconcileReceiptJournal({
    journalPath: mismatchPaths.journal,
    checkpointPath: mismatchPaths.checkpoint,
    run_id: runId,
    producerCheckpoint: { last_sequence: 2, record_count: 2 },
    reconciled_at: PROBE_RECONCILED_AT
  });
  const observed = {
    ...evidenceBindings(identity, runId, "MHRC-RCT-005", {
      operation_id: first.operation_id,
      correlation_id: first.correlation_id,
      sequence: first.sequence,
      record_hash: first.record_hash
    }),
    disposition: out.disposition,
    duplicates: out.duplicates.map((group) => ({
      operation_id: group.operation_id,
      event_ids: [...group.event_ids],
      authoritative_event_id: group.authoritative_event_id,
      payload_hash: group.payload_hash,
      effects_applied: group.effects_applied
    })),
    conflicts: out.conflicts.map((group) => ({
      operation_id: group.operation_id,
      payload_hashes: [...group.payload_hashes],
      reason: group.reason
    })),
    event_identity_conflicts: out.event_identity_conflicts.map((entry) => ({
      event_id: entry.event_id,
      sequences: [...entry.sequences]
    })),
    authoritative_effect_count: out.authoritative_effect_count,
    blocks_clean_close: out.blocks_clean_close,
    mismatch_probe: {
      disposition: mismatch.disposition,
      duplicates: mismatch.duplicates.length,
      conflicts: mismatch.conflicts.map((group) => ({
        operation_id: group.operation_id,
        payload_hashes: [...group.payload_hashes],
        reason: group.reason
      })),
      blocks_clean_close: mismatch.blocks_clean_close
    }
  };
  const satisfied = out.disposition === "succeeded" && out.duplicates.length === 1 && out.duplicates.every(
    (group) => group.operation_id.length > 0 && group.payload_hash.length > 0 && group.event_ids.length >= 2 && allDistinct(group.event_ids) && group.event_ids.indexOf(group.authoritative_event_id) !== -1 && group.effects_applied === 1
  ) && out.authoritative_effect_count === 1 && out.conflicts.length === 0 && out.event_identity_conflicts.length === 0 && out.blocks_clean_close === false && mismatch.disposition !== "succeeded" && mismatch.conflicts.length >= 1 && mismatch.conflicts.every(
    (group) => group.reason === "payload_hash_mismatch" && group.payload_hashes.length >= 2 && allDistinct(group.payload_hashes)
  ) && mismatch.blocks_clean_close === true;
  return { satisfied, observed };
}
var PROBES = Object.freeze({
  "MHRC-RCT-001": probeAppendOrder,
  "MHRC-RCT-002": probeInterruptedAppend,
  "MHRC-RCT-003": probeObservationLoss,
  "MHRC-RCT-004": probeSequenceGaps,
  "MHRC-RCT-005": probeDuplicateDelivery
});
function refuseEvaluation(control, reasonCode, assertions) {
  return {
    outcome: evaluationOutcome({
      type: "guild.boundary_outcome.v1",
      disposition: "refused",
      reason_code: reasonCode,
      assertions,
      facts: {
        refusal_control: control,
        owner_key: MH06_OWNER_KEY,
        suite_id: MH06_SUITE_ID,
        suite_version: MH06_SUITE_VERSION,
        evidence: []
      }
    }),
    packet: null
  };
}
function identityIsComplete(identity) {
  if (identity === null || typeof identity !== "object") return false;
  const record = identity;
  for (const field of EVIDENCE_IDENTITY_FIELDS) {
    const value = record[field];
    if (field === "contract_version") {
      if (typeof value !== "number" || !Number.isFinite(value)) return false;
      continue;
    }
    if (typeof value !== "string" || value.length === 0) return false;
  }
  return true;
}
function isExistingDirectory(target) {
  try {
    return fs15.statSync(target).isDirectory();
  } catch {
    return false;
  }
}
function removeQuietly(target) {
  try {
    fs15.rmSync(target, { recursive: true, force: true });
  } catch {
  }
}
function evaluateReceiptJournalConformance(request) {
  if (request === null || typeof request !== "object") {
    return refuseEvaluation(MH06_REFUSAL_CONTROLS.journalRootUnusable, "scenario_evidence_incomplete", [
      "a request that is not a record names no journal root, and evaluation writes journals"
    ]);
  }
  if ("stable_ids" in request) {
    return refuseEvaluation(MH06_REFUSAL_CONTROLS.callerSuppliedIds, "scenario_required_set_mismatch", [
      "the covered scenario set has exactly one source, and it is this module",
      "an agreeing caller-supplied set is refused too, because accepting a matching copy accepts the channel"
    ]);
  }
  if ("results" in request) {
    return refuseEvaluation(MH06_REFUSAL_CONTROLS.callerSuppliedResults, SCENARIO_RESULT_MISMATCH, [
      "result truth is produced by executing the journal, never accepted from the caller",
      "a fixture package offered in place of execution is the false-conformance shortcut this refusal exists for"
    ]);
  }
  if (!identityIsComplete(request.evidence_identity)) {
    return refuseEvaluation(MH06_REFUSAL_CONTROLS.identityIncomplete, "scenario_evidence_incomplete", [
      "evidence that names no complete identity is bound to no runtime"
    ]);
  }
  for (const stableId2 of MH06_SCENARIO_IDS) {
    const receiptRef = request.receipt_refs === void 0 ? void 0 : request.receipt_refs[stableId2];
    const freshness = request.evidence_freshness === void 0 ? void 0 : request.evidence_freshness[stableId2];
    if (typeof receiptRef !== "string" || receiptRef.length === 0) {
      return refuseEvaluation(
        MH06_REFUSAL_CONTROLS.evidenceBindingMissing,
        "scenario_receipt_reference_missing",
        ["every scenario result commits to a receipt reference"]
      );
    }
    if (typeof freshness !== "string" || EVIDENCE_FRESHNESS_VERDICTS.indexOf(freshness) === -1) {
      return refuseEvaluation(MH06_REFUSAL_CONTROLS.evidenceBindingMissing, "scenario_evidence_incomplete", [
        "every scenario result carries a typed freshness verdict"
      ]);
    }
  }
  const root = request.journal_root;
  const usableRoot = typeof root === "string" && root.length > 0 && path18.isAbsolute(root) && isExistingDirectory(root);
  if (!usableRoot) {
    return refuseEvaluation(MH06_REFUSAL_CONTROLS.journalRootUnusable, "scenario_evidence_incomplete", [
      "conformance evaluation writes journals, so it requires an absolute, existing, disposable root",
      "it never falls back to a directory of its own choosing"
    ]);
  }
  const port = request.journal === void 0 ? MH06_PRODUCTION_JOURNAL : request.journal;
  const identity = request.evidence_identity;
  const workspace = fs15.mkdtempSync(path18.join(root, PROBE_WORKSPACE_PREFIX));
  const verdicts = {};
  try {
    for (const stableId2 of MH06_SCENARIO_IDS) {
      verdicts[stableId2] = PROBES[stableId2](port, workspace, identity, request.run_id);
    }
  } finally {
    removeQuietly(workspace);
  }
  const evidence2 = MH06_SCENARIO_IDS.map((stableId2) => ({
    stable_id: stableId2,
    satisfied: verdicts[stableId2].satisfied,
    observed: verdicts[stableId2].observed
  }));
  const results = MH06_SCENARIO_IDS.map((stableId2) => {
    const expected = MH06_EXPECTED_OUTCOMES[stableId2];
    const satisfied = verdicts[stableId2].satisfied;
    return {
      stable_id: stableId2,
      outcome_type: expected.type,
      disposition: satisfied ? expected.disposition : "failed",
      reason_code: satisfied ? expected.reason_code : SCENARIO_RESULT_MISMATCH,
      receipt_ref: request.receipt_refs[stableId2],
      evidence_identity: { ...identity },
      evidence_freshness: request.evidence_freshness[stableId2]
    };
  });
  const allSatisfied = MH06_SCENARIO_IDS.every((stableId2) => verdicts[stableId2].satisfied);
  const packet = {
    schema_version: MH06_PACKET_SCHEMA,
    suite_id: MH06_SUITE_ID,
    suite_version: MH06_SUITE_VERSION,
    owner_key: MH06_OWNER_KEY,
    evidence_identity: { ...identity },
    stable_ids: [...MH06_SCENARIO_IDS],
    results
  };
  return {
    outcome: evaluationOutcome({
      type: "guild.receipt_outcome.v1",
      disposition: allSatisfied ? "succeeded" : "failed",
      reason_code: allSatisfied ? null : SCENARIO_RESULT_MISMATCH,
      assertions: [
        "each of the five W1/MH-06 scenarios was evaluated by executing the real receipt journal",
        "an interrupted append never reports durable success, and a torn tail is never parsed as a record",
        "a missing observation is never checked_clean, and every gap is bounded and classified",
        "one operation id and payload hash remains one logical receipt with one effect",
        "no promotion, release, signature, or policy decision happens here"
      ],
      facts: {
        owner_key: MH06_OWNER_KEY,
        suite_id: MH06_SUITE_ID,
        suite_version: MH06_SUITE_VERSION,
        evidence: evidence2
      }
    }),
    packet: freezeDeep(packet)
  };
}

// src/domains/telemetry/capture/guild-trace-emit.ts
var fs16 = __toESM(require("node:fs"));
var path19 = __toESM(require("node:path"));

// src/domains/telemetry/capture/guild-trace-events.ts
var crypto7 = __toESM(require("crypto"));
var ANALYSIS_EVENT_CLASSES = Object.freeze([
  "run_started",
  "run_closed",
  "run_attachment_resolved",
  "config_snapshot_written",
  "prompt_received",
  "prompt_normalized",
  "clarifying_question_asked",
  "implementation_authorized",
  "agent_dispatched",
  "agent_prompt_sent",
  "agent_response_received",
  "agent_handoff_written",
  "knowledge_lookup_started",
  "knowledge_lookup_result",
  "memory_lookup_started",
  "memory_lookup_result",
  "tool_call_started",
  "tool_call_finished",
  "tool_call_denied",
  "tool_call_failed",
  "loop_entered",
  "loop_iteration",
  "loop_exited",
  "loop_cap_hit",
  "phase_entered",
  "phase_concluded",
  "gate_started",
  "gate_concluded",
  "instruction_violation_detected",
  "user_steering_received",
  "correction_applied",
  "repeated_failure_detected",
  "recommendation_created",
  "recommendation_routed",
  "bug_report_prompted"
]);
var GUILD_TRACE_SCHEMA_VERSIONS = Object.freeze([
  "guild.trace.dispatch.v1",
  "guild.trace.recall.v1",
  "guild.trace.recall_decision.v1",
  "guild.trace.config_resolution.v1",
  "guild.trace.security_decision.v1",
  "guild.trace.degradation.v1",
  "guild.trace.model_inspection.v1",
  "guild.trace.analysis.v2"
]);
function validateBase(ev) {
  if (typeof ev !== "object" || ev === null) {
    return { ok: false, reason: "event must be a non-null object" };
  }
  const e = ev;
  if (typeof e["schema_version"] !== "string" || e["schema_version"] === "") {
    return { ok: false, reason: "schema_version must be a non-empty string" };
  }
  if (!GUILD_TRACE_SCHEMA_VERSIONS.includes(e["schema_version"])) {
    return { ok: false, reason: `unknown schema_version: ${e["schema_version"]}` };
  }
  if (typeof e["ts"] !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(e["ts"])) {
    return { ok: false, reason: "ts must be an ISO-8601 timestamp string" };
  }
  if (typeof e["run_id"] !== "string" || e["run_id"] === "") {
    return { ok: false, reason: "run_id must be a non-empty string" };
  }
  if (typeof e["lane_id"] !== "string") {
    return { ok: false, reason: "lane_id must be a string (empty string for lead session)" };
  }
  return { ok: true };
}
var DISPATCH_BACKENDS = ["agent", "cmux", "tmux", "remote", "unknown"];
var RECALL_BRANCHES = ["sqlite", "file-bm25", "fs-scan", "kg-query", "structural", "combined", "empty"];
var SECURITY_OUTCOMES = ["allow", "ask", "deny", "audit", "pass-through"];
var DEGRADATION_SURFACES = ["dispatch", "recall", "config", "hook", "host-capability", "other"];
function validateDispatchEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.dispatch.v1") {
    return { ok: false, reason: `wrong schema_version for dispatch: ${e["schema_version"]}` };
  }
  if (typeof e["specialist"] !== "string" || e["specialist"] === "") {
    return { ok: false, reason: "specialist must be a non-empty string" };
  }
  if (typeof e["phase"] !== "string" || e["phase"] === "") {
    return { ok: false, reason: "phase must be a non-empty string" };
  }
  if (typeof e["task_id"] !== "string" || e["task_id"] === "") {
    return { ok: false, reason: "task_id must be a non-empty string" };
  }
  if (!DISPATCH_BACKENDS.includes(e["backend"])) {
    return { ok: false, reason: `backend must be one of: ${DISPATCH_BACKENDS.join(", ")}` };
  }
  if (typeof e["backend_rung"] !== "number" || e["backend_rung"] < 0 || e["backend_rung"] > 4) {
    return { ok: false, reason: "backend_rung must be a number 0-4" };
  }
  if (typeof e["dispatched_at"] !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(e["dispatched_at"])) {
    return { ok: false, reason: "dispatched_at must be an ISO-8601 timestamp string" };
  }
  for (const optKey of ["attribution_specialist", "pane_id", "pane_target", "pane_backend"]) {
    if (e[optKey] === void 0) continue;
    if (typeof e[optKey] !== "string" || e[optKey] === "") {
      return { ok: false, reason: `${optKey}, when present, must be a non-empty string` };
    }
  }
  if (e["pane_backend"] !== void 0) {
    if (e["backend"] !== "unknown") {
      return {
        ok: false,
        reason: `pane_backend is only for a surface the backend enum cannot name; it must not accompany backend "${e["backend"]}"`
      };
    }
    if (e["backend_rung"] < 1) {
      return {
        ok: false,
        reason: "pane_backend marks a CONFIRMED dispatch, so backend_rung must be >= 1"
      };
    }
  }
  return { ok: true };
}
function validateRecallEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.recall.v1") {
    return { ok: false, reason: `wrong schema_version for recall: ${e["schema_version"]}` };
  }
  if (typeof e["query"] !== "string" || e["query"] === "") {
    return { ok: false, reason: "query must be a non-empty string" };
  }
  if (!RECALL_BRANCHES.includes(e["branch"])) {
    return { ok: false, reason: `branch must be one of: ${RECALL_BRANCHES.join(", ")}` };
  }
  if (typeof e["chunk_count"] !== "number" || e["chunk_count"] < 0) {
    return { ok: false, reason: "chunk_count must be a non-negative number" };
  }
  if (typeof e["duration_ms"] !== "number" || e["duration_ms"] < 0) {
    return { ok: false, reason: "duration_ms must be a non-negative number" };
  }
  if (typeof e["had_quarantine"] !== "boolean") {
    return { ok: false, reason: "had_quarantine must be a boolean" };
  }
  if (typeof e["cwd_redacted"] !== "string") {
    return { ok: false, reason: "cwd_redacted must be a string" };
  }
  return { ok: true };
}
var LANE_OUTCOMES = ["success", "failure", "unknown"];
function validateRecallDecisionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.recall_decision.v1") {
    return { ok: false, reason: `wrong schema_version for recall_decision: ${e["schema_version"]}` };
  }
  if (typeof e["query_hash"] !== "string" || !/^[0-9a-f]{16}$/.test(e["query_hash"])) {
    return { ok: false, reason: "query_hash must be exactly 16 lowercase hex chars (sha256[:16])" };
  }
  if (typeof e["query_preview"] !== "string") {
    return { ok: false, reason: "query_preview must be a string (may be empty)" };
  }
  if (e["query_preview"].length > 60) {
    return { ok: false, reason: "query_preview must be <= 60 chars (no raw-query leak)" };
  }
  if (!RECALL_BRANCHES.includes(e["branch"])) {
    return { ok: false, reason: `branch must be one of: ${RECALL_BRANCHES.join(", ")}` };
  }
  if (typeof e["top_score"] !== "number" || e["top_score"] < 0 || !isFinite(e["top_score"])) {
    return { ok: false, reason: "top_score must be a finite number >= 0" };
  }
  if (typeof e["threshold"] !== "number" || e["threshold"] < 0 || !isFinite(e["threshold"])) {
    return { ok: false, reason: "threshold must be a finite number >= 0" };
  }
  if (typeof e["read_skip_fired"] !== "boolean") {
    return { ok: false, reason: "read_skip_fired must be a boolean" };
  }
  if (typeof e["chunk_count"] !== "number" || e["chunk_count"] < 0) {
    return { ok: false, reason: "chunk_count must be a non-negative number" };
  }
  if (typeof e["scored"] !== "boolean") {
    return { ok: false, reason: "scored must be a boolean" };
  }
  if (!LANE_OUTCOMES.includes(e["lane_outcome"])) {
    return { ok: false, reason: `lane_outcome must be one of: ${LANE_OUTCOMES.join(", ")}` };
  }
  return { ok: true };
}
function validateConfigResolutionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.config_resolution.v1") {
    return { ok: false, reason: `wrong schema_version for config_resolution: ${e["schema_version"]}` };
  }
  if (typeof e["rigor"] !== "string" || e["rigor"] === "") {
    return { ok: false, reason: "rigor must be a non-empty string" };
  }
  if (typeof e["agent_mode"] !== "string" || e["agent_mode"] === "") {
    return { ok: false, reason: "agent_mode must be a non-empty string" };
  }
  if (typeof e["layers"] !== "object" || e["layers"] === null) {
    return { ok: false, reason: "layers must be an object" };
  }
  const layers = e["layers"];
  for (const boolKey of ["workspace", "workspace_local", "project", "project_local", "cli"]) {
    if (typeof layers[boolKey] !== "boolean") {
      return { ok: false, reason: `layers.${boolKey} must be a boolean` };
    }
  }
  if (layers["rigor"] !== null && typeof layers["rigor"] !== "string") {
    return { ok: false, reason: "layers.rigor must be a string or null" };
  }
  if (typeof e["duration_ms"] !== "number" || e["duration_ms"] < 0) {
    return { ok: false, reason: "duration_ms must be a non-negative number" };
  }
  if (typeof e["config_fingerprint"] !== "string" || e["config_fingerprint"] === "") {
    return { ok: false, reason: "config_fingerprint must be a non-empty string" };
  }
  return { ok: true };
}
function validateSecurityDecisionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.security_decision.v1") {
    return { ok: false, reason: `wrong schema_version for security_decision: ${e["schema_version"]}` };
  }
  if (typeof e["tool_name"] !== "string" || e["tool_name"] === "") {
    return { ok: false, reason: "tool_name must be a non-empty string" };
  }
  if (!SECURITY_OUTCOMES.includes(e["decision"])) {
    return { ok: false, reason: `decision must be one of: ${SECURITY_OUTCOMES.join(", ")}` };
  }
  if (typeof e["bypass_mode"] !== "boolean") {
    return { ok: false, reason: "bypass_mode must be a boolean" };
  }
  if (typeof e["policy_forced"] !== "boolean") {
    return { ok: false, reason: "policy_forced must be a boolean" };
  }
  if (typeof e["autonomy_mode"] !== "string" || e["autonomy_mode"] === "") {
    return { ok: false, reason: "autonomy_mode must be a non-empty string" };
  }
  if (!["env", "file", "none"].includes(e["scope_source"])) {
    return { ok: false, reason: "scope_source must be 'env', 'file', or 'none'" };
  }
  return { ok: true };
}
function validateDegradationEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.degradation.v1") {
    return { ok: false, reason: `wrong schema_version for degradation: ${e["schema_version"]}` };
  }
  if (!DEGRADATION_SURFACES.includes(e["surface"])) {
    return { ok: false, reason: `surface must be one of: ${DEGRADATION_SURFACES.join(", ")}` };
  }
  if (typeof e["reason"] !== "string" || e["reason"] === "") {
    return { ok: false, reason: "reason must be a non-empty string" };
  }
  if (typeof e["attempted"] !== "string" || e["attempted"] === "") {
    return { ok: false, reason: "attempted must be a non-empty string" };
  }
  if (typeof e["fallback"] !== "string" || e["fallback"] === "") {
    return { ok: false, reason: "fallback must be a non-empty string" };
  }
  if (!["warn", "error"].includes(e["severity"])) {
    return { ok: false, reason: "severity must be 'warn' or 'error'" };
  }
  return { ok: true };
}
function validateModelInspectionEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.model_inspection.v1") {
    return { ok: false, reason: `wrong schema_version for model_inspection: ${e["schema_version"]}` };
  }
  for (const key of ["host_family", "host_surface", "identity_trust", "catalog_state", "actual_model", "independence"]) {
    if (typeof e[key] !== "string" || e[key] === "") {
      return { ok: false, reason: `${key} must be a non-empty string` };
    }
  }
  if (e["selection_model"] !== null && (typeof e["selection_model"] !== "string" || e["selection_model"] === "")) {
    return { ok: false, reason: "selection_model must be a non-empty string or null" };
  }
  if (typeof e["unknowns_count"] !== "number" || e["unknowns_count"] < 0 || !Number.isInteger(e["unknowns_count"])) {
    return { ok: false, reason: "unknowns_count must be a non-negative integer" };
  }
  return { ok: true };
}
function validateAnalysisTraceEvent(ev) {
  const base = validateBase(ev);
  if (!base.ok) return base;
  const e = ev;
  if (e["schema_version"] !== "guild.trace.analysis.v2") {
    return { ok: false, reason: `wrong schema_version for analysis trace: ${e["schema_version"]}` };
  }
  if (!ANALYSIS_EVENT_CLASSES.includes(e["event_class"])) {
    return { ok: false, reason: `unknown analysis event_class: ${e["event_class"]}` };
  }
  if (!["lead", "agent", "user", "tool", "system"].includes(e["actor_type"])) {
    return { ok: false, reason: "actor_type must be lead|agent|user|tool|system" };
  }
  if (typeof e["actor_id"] !== "string" || e["actor_id"] === "") {
    return { ok: false, reason: "actor_id must be a non-empty string" };
  }
  if (!["ok", "error", "denied", "incomplete", "unknown"].includes(e["status"])) {
    return { ok: false, reason: "status must be ok|error|denied|incomplete|unknown" };
  }
  const allowedKeys = /* @__PURE__ */ new Set([
    "schema_version",
    "ts",
    "run_id",
    "lane_id",
    "event_class",
    "actor_type",
    "actor_id",
    "status",
    "span_id",
    "parent_span_id",
    "phase",
    "task_id",
    "initiative_id",
    "run_scope",
    "prompt_hash",
    "payload_ref",
    "redaction",
    "duration_ms",
    "tokens",
    "config_snapshot_ref",
    "signature"
  ]);
  for (const key of Object.keys(e)) {
    if (!allowedKeys.has(key)) return { ok: false, reason: `unknown analysis field: ${key}` };
  }
  if (e["run_scope"] !== void 0 && !["initiative", "independent"].includes(e["run_scope"])) {
    return { ok: false, reason: "run_scope must be initiative|independent when present" };
  }
  if (e["duration_ms"] !== void 0 && (typeof e["duration_ms"] !== "number" || e["duration_ms"] < 0)) {
    return { ok: false, reason: "duration_ms must be a non-negative number when present" };
  }
  for (const key of ["span_id", "parent_span_id", "phase", "task_id", "initiative_id", "prompt_hash", "payload_ref", "config_snapshot_ref", "signature"]) {
    if (e[key] !== void 0 && (typeof e[key] !== "string" || e[key] === "")) {
      return { ok: false, reason: `${key} must be a non-empty string when present` };
    }
  }
  if (e["redaction"] !== void 0 && !["none", "redacted", "omitted"].includes(e["redaction"])) {
    return { ok: false, reason: "redaction must be none|redacted|omitted when present" };
  }
  if (e["tokens"] !== void 0) {
    if (typeof e["tokens"] !== "object" || e["tokens"] === null || Array.isArray(e["tokens"])) {
      return { ok: false, reason: "tokens must be an object when present" };
    }
    for (const [key, value] of Object.entries(e["tokens"])) {
      if (!["input", "output", "cached", "cost_usd"].includes(key) || typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return { ok: false, reason: `tokens.${key} must be a non-negative finite number` };
      }
    }
  }
  return ANALYSIS_CLASS_VALIDATORS[e["event_class"]](e);
}
var ANALYSIS_CLASS_REQUIREMENTS = Object.freeze({
  run_started: ["run_scope"],
  run_closed: ["run_scope"],
  run_attachment_resolved: ["run_scope", "signature"],
  config_snapshot_written: [],
  prompt_received: ["prompt_hash", "redaction", "span_id"],
  prompt_normalized: ["prompt_hash", "redaction", "span_id"],
  clarifying_question_asked: ["prompt_hash", "redaction", "span_id"],
  implementation_authorized: ["span_id", "signature"],
  agent_dispatched: ["task_id", "span_id"],
  agent_prompt_sent: ["prompt_hash", "redaction", "span_id", "task_id"],
  agent_response_received: ["span_id"],
  agent_handoff_written: ["task_id", "span_id", "payload_ref"],
  knowledge_lookup_started: ["span_id", "prompt_hash"],
  knowledge_lookup_result: ["span_id", "prompt_hash"],
  memory_lookup_started: ["span_id", "prompt_hash"],
  memory_lookup_result: ["span_id", "prompt_hash"],
  tool_call_started: ["span_id"],
  tool_call_finished: ["span_id", "duration_ms"],
  tool_call_denied: ["span_id", "signature"],
  tool_call_failed: ["span_id", "duration_ms"],
  loop_entered: ["span_id", "signature"],
  loop_iteration: ["span_id", "signature"],
  loop_exited: ["span_id", "signature"],
  loop_cap_hit: ["span_id", "signature"],
  phase_entered: ["span_id", "phase"],
  phase_concluded: ["span_id", "phase"],
  gate_started: ["span_id", "signature"],
  gate_concluded: ["span_id", "signature"],
  instruction_violation_detected: ["span_id", "signature"],
  user_steering_received: ["span_id", "signature"],
  correction_applied: ["span_id", "signature"],
  repeated_failure_detected: ["span_id", "signature"],
  recommendation_created: ["span_id", "signature"],
  recommendation_routed: ["span_id", "signature"],
  bug_report_prompted: ["span_id", "signature"]
});
var TOOL_DENIAL_CAUSES = Object.freeze(["policy", "user", "host_unavailable", "capability_absent"]);
var TOOL_DENIAL_SIGNATURE = new RegExp(`^(?:${TOOL_DENIAL_CAUSES.join("|")}):[A-Za-z0-9_.:-]{1,200}$`);
function requireFields(e, eventClass) {
  const missing = ANALYSIS_CLASS_REQUIREMENTS[eventClass].filter((key) => e[key] === void 0);
  return missing.length === 0 ? { ok: true } : { ok: false, reason: `${eventClass} requires ${missing.join(", ")}` };
}
function classValidator(eventClass, extra) {
  return (e) => {
    const required = requireFields(e, eventClass);
    if (!required.ok || !extra) return required;
    const reason = extra(e);
    return reason === null ? { ok: true } : { ok: false, reason: `${eventClass}: ${reason}` };
  };
}
var redactedPrompt = (e) => e["redaction"] === "none" ? "redaction must be redacted|omitted for a prompt-bearing class" : null;
var ANALYSIS_CLASS_VALIDATORS = Object.freeze(
  Object.fromEntries(ANALYSIS_EVENT_CLASSES.map((eventClass) => {
    switch (eventClass) {
      case "run_attachment_resolved":
        return [eventClass, classValidator(eventClass, (e) => String(e["signature"]).startsWith(`${e["run_scope"]}:`) ? null : "signature must start with <run_scope>:")];
      case "config_snapshot_written":
        return [eventClass, classValidator(eventClass, (e) => e["config_snapshot_ref"] === void 0 && e["payload_ref"] === void 0 ? "requires config_snapshot_ref or payload_ref" : null)];
      case "prompt_received":
      case "prompt_normalized":
      case "clarifying_question_asked":
      case "agent_prompt_sent":
        return [eventClass, classValidator(eventClass, redactedPrompt)];
      case "tool_call_denied":
        return [eventClass, classValidator(eventClass, (e) => e["status"] !== "denied" ? "status must be denied" : !TOOL_DENIAL_SIGNATURE.test(String(e["signature"])) ? `signature must be <${TOOL_DENIAL_CAUSES.join("|")}>:<tool>[:<action>]` : null)];
      case "instruction_violation_detected":
      case "user_steering_received":
      case "correction_applied":
      case "repeated_failure_detected":
      case "recommendation_created":
      case "recommendation_routed":
      case "bug_report_prompted":
        return [eventClass, classValidator(eventClass, (e) => /^\S{1,256}$/.test(String(e["signature"])) ? null : "signature must be 1-256 non-whitespace chars")];
      case "tool_call_failed":
        return [eventClass, classValidator(eventClass, (e) => e["status"] !== "error" ? "status must be error" : null)];
      default:
        return [eventClass, classValidator(eventClass)];
    }
  }))
);
function toolDenialSignature(cause, tool, action) {
  return [cause, tool, ...action ? [action] : []].join(":");
}
function toolActionSignature(tool, commandRedacted) {
  const digest = crypto7.createHash("sha256").update(`${tool}
${commandRedacted}`).digest("hex").slice(0, 16);
  return `tool:${tool}:${digest}`;
}
var TWIN_TERMINAL_SUFFIXES = ["_finished", "_failed", "_denied", "_concluded", "_exited", "_result", "_closed", "_cap_hit"];
var TWIN_STATUS_RANK = { ok: 0, unknown: 1, incomplete: 2, denied: 3, error: 4 };
function twinRank(value) {
  const typed = value["schema_version"] === "guild.trace.analysis.v2" ? 1 : 0;
  const cls = typeof value["event_class"] === "string" ? value["event_class"] : "";
  const terminal = TWIN_TERMINAL_SUFFIXES.some((suffix) => cls.endsWith(suffix)) ? 1 : 0;
  const status = TWIN_STATUS_RANK[value["status"]] ?? -1;
  return [typed, terminal, status];
}
function outranks(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
function twinEligible(value, runId) {
  const schema = value["schema_version"];
  if (typeof schema === "string" && schema.startsWith("guild.trace.")) {
    return value["run_id"] === runId && validateGuildTraceEvent(value).ok;
  }
  const rowRun = value["run_id"];
  return rowRun === void 0 || rowRun === runId;
}
function collapseSpanTwins(rows, runId) {
  const actions = [];
  const bySpan = /* @__PURE__ */ new Map();
  for (const row of rows) {
    if (!twinEligible(row.value, runId)) continue;
    const span = typeof row.value["span_id"] === "string" && row.value["span_id"] !== "" ? row.value["span_id"] : null;
    if (span === null) {
      actions.push({ action: row, refs: [row.ref], span_id: null });
      continue;
    }
    const existing = bySpan.get(span);
    if (!existing) {
      const entry = { action: row, refs: [row.ref], span_id: span };
      bySpan.set(span, entry);
      actions.push(entry);
      continue;
    }
    existing.refs.push(row.ref);
    if (outranks(twinRank(row.value), twinRank(existing.action.value))) existing.action = row;
  }
  return actions.map(({ action, refs, span_id }) => ({ action, refs: [...new Set(refs)].sort(), span_id }));
}
function validateGuildTraceEvent(ev) {
  if (typeof ev !== "object" || ev === null) {
    return { ok: false, reason: "event must be a non-null object" };
  }
  const sv = ev["schema_version"];
  switch (sv) {
    case "guild.trace.analysis.v2":
      return validateAnalysisTraceEvent(ev);
    case "guild.trace.model_inspection.v1":
      return validateModelInspectionEvent(ev);
    case "guild.trace.dispatch.v1":
      return validateDispatchEvent(ev);
    case "guild.trace.recall.v1":
      return validateRecallEvent(ev);
    case "guild.trace.recall_decision.v1":
      return validateRecallDecisionEvent(ev);
    case "guild.trace.config_resolution.v1":
      return validateConfigResolutionEvent(ev);
    case "guild.trace.security_decision.v1":
      return validateSecurityDecisionEvent(ev);
    case "guild.trace.degradation.v1":
      return validateDegradationEvent(ev);
    default:
      return { ok: false, reason: `unknown schema_version: ${sv}` };
  }
}
function makeDispatchEvent(fields) {
  return { schema_version: "guild.trace.dispatch.v1", ...fields };
}
function makeAnalysisTraceEvent(fields) {
  return { schema_version: "guild.trace.analysis.v2", ...fields };
}
function makeRecallEvent(fields) {
  return { schema_version: "guild.trace.recall.v1", ...fields };
}
function makeRecallDecisionEvent(fields) {
  return { schema_version: "guild.trace.recall_decision.v1", ...fields };
}
function makeConfigResolutionEvent(fields) {
  return { schema_version: "guild.trace.config_resolution.v1", ...fields };
}
function makeSecurityDecisionEvent(fields) {
  return { schema_version: "guild.trace.security_decision.v1", ...fields };
}
function makeDegradationEvent(fields) {
  return { schema_version: "guild.trace.degradation.v1", ...fields };
}
function makeModelInspectionEvent(fields) {
  return { schema_version: "guild.trace.model_inspection.v1", ...fields };
}

// src/domains/telemetry/capture/guild-trace-emit.ts
function liveLogPath(runDir2) {
  return path19.join(runDir2, "logs", "v1.4-events.jsonl");
}
function emitTraceEvent(event, runDir2) {
  if (!runDir2) return false;
  const validationResult = validateGuildTraceEvent(event);
  if (!validationResult.ok) {
    const schemaVersion = event["schema_version"];
    const failResult = validationResult;
    process.stderr.write(
      `[guild-trace-emit] WARN: dropping invalid trace event (${schemaVersion}): ${failResult.reason}
`
    );
    return false;
  }
  try {
    const live = liveLogPath(runDir2);
    const dir = path19.dirname(live);
    const line = JSON.stringify(event) + "\n";
    guardRunWrite(live, () => {
      fs16.mkdirSync(dir, { recursive: true });
      fs16.appendFileSync(live, line, "utf8");
    });
    return true;
  } catch (err) {
    if (err instanceof RunClosedError) return false;
    process.stderr.write(
      `[guild-trace-emit] WARN: could not write trace event to ${runDir2}/logs/v1.4-events.jsonl: ${err instanceof Error ? err.message : String(err)}
`
    );
    return false;
  }
}

// src/domains/telemetry/capture/task-cell-telemetry.ts
var fs17 = __toESM(require("fs"));
var path20 = __toESM(require("path"));
var TASK_CELL_LIFECYCLE_EVENT_SCHEMA = "guild.task_cell_lifecycle_event.v1";
var TASK_CELL_USAGE_SCHEMA = "guild.task_cell_usage.v1";
var TASK_CELL_LIFECYCLE_EVENTS = Object.freeze([
  "spawn_started",
  "spawned",
  "ready",
  "assignment_delivered",
  "assignment_acknowledged",
  "running",
  "handoff_submitted",
  "handoff_validated",
  "handoff_accepted",
  "termination_started",
  "terminated",
  "failed",
  "cancelled",
  "timed_out",
  "rejected",
  "orphaned",
  "reaped"
]);
var SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/;
var EVENT_NAMES = new Set(TASK_CELL_LIFECYCLE_EVENTS);
var SUBSTRATES = /* @__PURE__ */ new Set(["tmux", "in-process", "serial", "remote"]);
var MECHANICS = /* @__PURE__ */ new Set(["native", "wrapped", "bridged", "emulated", "degraded"]);
var TERMINAL_EVENTS = /* @__PURE__ */ new Set(["terminated", "failed", "cancelled", "timed_out", "rejected", "reaped"]);
function own(o, key) {
  const descriptor = Object.getOwnPropertyDescriptor(o, key);
  return descriptor && "value" in descriptor ? descriptor.value : void 0;
}
function plain(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function nonBlank(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function validIso(value) {
  return nonBlank(value) && Number.isFinite(Date.parse(value));
}
function validSegment(value) {
  return nonBlank(value) && SAFE_SEGMENT.test(value) && value !== "." && value !== "..";
}
function validNonNegative(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function eventRecord(value) {
  if (!plain(value)) return null;
  const strings2 = ["event_id", "run_id", "cell_id", "logical_task_id", "task_run_id", "attempt_id", "instance_id"];
  if (own(value, "schema_version") !== TASK_CELL_LIFECYCLE_EVENT_SCHEMA) return null;
  if (strings2.some((key) => !validSegment(own(value, key)))) return null;
  if (!EVENT_NAMES.has(String(own(value, "event_name"))) || !validIso(own(value, "at"))) return null;
  if (!Number.isInteger(own(value, "attempt")) || Number(own(value, "attempt")) < 1) return null;
  if (!SUBSTRATES.has(String(own(value, "substrate"))) || !MECHANICS.has(String(own(value, "mechanics_mode")))) return null;
  const losses = own(value, "degradation_reasons");
  if (!Array.isArray(losses) || losses.some((item) => !nonBlank(item))) return null;
  for (const key of ["specialist_type_hash", "specialist_profile_hash", "context_bundle_hash", "host_capabilities_hash", "projection_hash"]) {
    const item = own(value, key);
    if (item !== void 0 && !nonBlank(item)) return null;
  }
  const bytes = own(value, "context_bundle_bytes");
  if (bytes !== void 0 && (!Number.isInteger(bytes) || Number(bytes) < 0)) return null;
  return value;
}
function usageRecord(value) {
  if (!plain(value) || own(value, "schema_version") !== TASK_CELL_USAGE_SCHEMA) return null;
  for (const key of ["run_id", "cell_id", "logical_task_id", "task_run_id", "attempt_id", "instance_id"]) {
    if (!validSegment(own(value, key))) return null;
  }
  if (!Number.isInteger(own(value, "attempt")) || Number(own(value, "attempt")) < 1) return null;
  if (!validNonNegative(own(value, "tokens")) || !Number.isInteger(own(value, "tokens"))) return null;
  if (!validNonNegative(own(value, "cost_usd")) || !nonBlank(own(value, "source")) || !validIso(own(value, "measured_at"))) return null;
  return value;
}
function telemetryDir(cwd, runId) {
  if (!validSegment(runId)) throw new Error(`unsafe run id: ${JSON.stringify(runId)}`);
  const target = path20.join(GUILD_DIR_NAME, "runs", runId, "task-cell-telemetry", "events.jsonl");
  const prepared = prepareContainedWrite(cwd, target, { policy: "physical", requireRegularFileLeaf: true });
  if (isRefused(prepared)) throw new Error(`task-cell telemetry path refused (${prepared.code})`);
  return prepared.realDir;
}
function eventsPath(cwd, runId) {
  return path20.join(telemetryDir(cwd, runId), "events.jsonl");
}
function containedChildDir(parent, name) {
  const prepared = prepareContainedWrite(parent, path20.join(name, ".containment-probe"), { policy: "physical" });
  if (isRefused(prepared)) throw new Error(`task-cell telemetry ${name} path refused (${prepared.code})`);
  return prepared.realDir;
}
function readTaskCellLifecycleEvents(input) {
  const file = eventsPath(input.cwd, input.runId);
  if (!fs17.existsSync(file)) return [];
  const ids = /* @__PURE__ */ new Set();
  const lastAt = /* @__PURE__ */ new Map();
  const identities = /* @__PURE__ */ new Map();
  const events = [];
  const lines = fs17.readFileSync(file, "utf8").split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) continue;
    let raw;
    try {
      raw = JSON.parse(line);
    } catch {
      throw new Error(`invalid telemetry ledger at line ${index + 1}`);
    }
    const event = eventRecord(raw);
    if (!event || event.run_id !== input.runId) throw new Error(`invalid telemetry ledger at line ${index + 1}`);
    if (ids.has(event.event_id)) throw new Error(`duplicate event_id: ${event.event_id}`);
    const identity = {
      cell_id: event.cell_id,
      logical_task_id: event.logical_task_id,
      task_run_id: event.task_run_id,
      attempt: event.attempt,
      attempt_id: event.attempt_id,
      substrate: event.substrate,
      mechanics_mode: event.mechanics_mode
    };
    const priorIdentity = identities.get(event.instance_id);
    if (priorIdentity && JSON.stringify(priorIdentity) !== JSON.stringify(identity)) {
      throw new Error(`lifecycle identity drift for ${event.instance_id} at line ${index + 1}`);
    }
    const timestamp = Date.parse(event.at);
    const priorAt = lastAt.get(event.instance_id);
    if (priorAt !== void 0 && timestamp < priorAt) throw new Error(`non-monotonic lifecycle event for ${event.instance_id} at line ${index + 1}`);
    ids.add(event.event_id);
    identities.set(event.instance_id, identity);
    lastAt.set(event.instance_id, timestamp);
    events.push(event);
  }
  return events;
}
function appendTaskCellLifecycleEvent(input) {
  const event = { schema_version: TASK_CELL_LIFECYCLE_EVENT_SCHEMA, ...input.event };
  if (!eventRecord(event)) throw new Error("invalid guild.task_cell_lifecycle_event.v1");
  const root = telemetryDir(input.cwd, event.run_id);
  const eventIds = containedChildDir(root, "event-ids");
  const marker = path20.join(eventIds, event.event_id);
  try {
    fs17.writeFileSync(marker, `${event.at}
`, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (error.code === "EEXIST") throw new Error(`duplicate event_id: ${event.event_id}`);
    throw error;
  }
  fs17.appendFileSync(eventsPath(input.cwd, event.run_id), `${JSON.stringify(event)}
`, { encoding: "utf8", flag: "a" });
  return event;
}
function recordTaskCellUsage(input) {
  const usage2 = usageRecord(input.usage);
  if (!usage2) throw new Error("invalid guild.task_cell_usage.v1");
  const dir = containedChildDir(telemetryDir(input.cwd, usage2.run_id), "usage");
  const file = path20.join(dir, `${usage2.instance_id}.json`);
  if (fs17.existsSync(file)) {
    const stat = fs17.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`usage record is not a regular file: ${usage2.instance_id}`);
    let existing;
    try {
      existing = JSON.parse(fs17.readFileSync(file, "utf8"));
    } catch {
      throw new Error(`invalid existing usage record: ${usage2.instance_id}`);
    }
    const validated = usageRecord(existing);
    if (!validated || JSON.stringify(validated) !== JSON.stringify(usage2)) throw new Error(`conflicting usage record already exists: ${usage2.instance_id}`);
    return path20.relative(fs17.realpathSync(path20.resolve(input.cwd)), file);
  }
  fs17.writeFileSync(file, `${JSON.stringify(usage2, null, 2)}
`, { encoding: "utf8", flag: "wx" });
  return path20.relative(fs17.realpathSync(path20.resolve(input.cwd)), file);
}
function importTaskCellUsageFromTrace(input) {
  const lifecycle = readTaskCellLifecycleEvents(input);
  const instanceIds = [...new Set(lifecycle.map((item) => item.instance_id))].sort();
  if (instanceIds.length === 0) return { ok: false, imported: [], unavailable: [], parse_errors: 0 };
  const runDir2 = path20.join(durableGuildDir(fs17.realpathSync(path20.resolve(input.cwd))), "runs", input.runId);
  const canonical = path20.join(runDir2, "logs", "v1.4-events.jsonl");
  const legacy = path20.join(runDir2, "events.ndjson");
  const traceFile = fs17.existsSync(canonical) ? canonical : legacy;
  if (!fs17.existsSync(traceFile)) {
    return {
      ok: false,
      imported: [],
      unavailable: instanceIds.map((instance_id) => ({ instance_id, reason: "no canonical or legacy trace log" })),
      parse_errors: 0
    };
  }
  const events = [];
  let parseErrors = 0;
  for (const rawLine of fs17.readFileSync(traceFile, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line);
      if (plain(parsed)) events.push(parsed);
      else parseErrors += 1;
    } catch {
      parseErrors += 1;
    }
  }
  if (parseErrors > 0) {
    return {
      ok: false,
      imported: [],
      unavailable: instanceIds.map((instance_id) => ({ instance_id, reason: "trace log contains parse errors" })),
      parse_errors: parseErrors
    };
  }
  const eventIds = /* @__PURE__ */ new Set();
  for (const event of events) {
    const eventId = own(event, "event_id");
    if (!nonBlank(eventId)) continue;
    if (eventIds.has(eventId)) {
      return {
        ok: false,
        imported: [],
        unavailable: instanceIds.map((instance_id) => ({ instance_id, reason: `duplicate trace event_id ${eventId}` })),
        parse_errors: 0
      };
    }
    eventIds.add(eventId);
  }
  const imported = [];
  const unavailable = [];
  for (const instanceId of instanceIds) {
    let tokens = 0;
    let cost = 0;
    let sawTokens = false;
    let sawCost = false;
    let measuredAt = null;
    let invalidUsageField = null;
    for (const event of events) {
      if (own(event, "task_cell_instance_id") !== instanceId) continue;
      const traceTokens = own(event, "tokens");
      if (!plain(traceTokens)) {
        if (Object.prototype.hasOwnProperty.call(event, "tokens")) invalidUsageField = "tokens envelope";
        if (invalidUsageField) break;
        continue;
      }
      for (const key of ["input", "output", "cached", "cost_usd"]) {
        if (Object.prototype.hasOwnProperty.call(traceTokens, key) && !validNonNegative(own(traceTokens, key))) {
          invalidUsageField = key;
          break;
        }
      }
      if (invalidUsageField) break;
      const inputTokens = own(traceTokens, "input");
      const outputTokens = own(traceTokens, "output");
      const eventCost = own(traceTokens, "cost_usd");
      if (validNonNegative(inputTokens)) {
        tokens += inputTokens;
        sawTokens = true;
      }
      if (validNonNegative(outputTokens)) {
        tokens += outputTokens;
        sawTokens = true;
      }
      if (validNonNegative(eventCost)) {
        cost += eventCost;
        sawCost = true;
      }
      const at = own(event, "at") ?? own(event, "ts");
      if (validIso(at) && (measuredAt === null || Date.parse(at) > Date.parse(measuredAt))) measuredAt = at;
    }
    if (invalidUsageField) {
      unavailable.push({ instance_id: instanceId, reason: `trace usage contains invalid ${invalidUsageField}` });
      continue;
    }
    if (!sawTokens) {
      unavailable.push({ instance_id: instanceId, reason: "no exact-instance token usage in trace" });
      continue;
    }
    if (!sawCost) {
      unavailable.push({ instance_id: instanceId, reason: "no exact-instance cost usage in trace" });
      continue;
    }
    if (measuredAt === null) {
      unavailable.push({ instance_id: instanceId, reason: "trace usage has no valid timestamp" });
      continue;
    }
    const first = lifecycle.find((item) => item.instance_id === instanceId);
    recordTaskCellUsage({
      cwd: input.cwd,
      usage: {
        schema_version: TASK_CELL_USAGE_SCHEMA,
        run_id: first.run_id,
        cell_id: first.cell_id,
        logical_task_id: first.logical_task_id,
        task_run_id: first.task_run_id,
        attempt: first.attempt,
        attempt_id: first.attempt_id,
        instance_id: instanceId,
        tokens: Math.round(tokens),
        cost_usd: Math.round(cost * 1e9) / 1e9,
        source: "guild.trace_event.v2",
        measured_at: measuredAt
      }
    });
    imported.push(instanceId);
  }
  return { ok: unavailable.length === 0, imported, unavailable, parse_errors: 0 };
}
function readUsage(cwd, runId, instanceId) {
  const file = path20.join(telemetryDir(cwd, runId), "usage", `${instanceId}.json`);
  if (!fs17.existsSync(file)) return null;
  let raw;
  try {
    raw = JSON.parse(fs17.readFileSync(file, "utf8"));
  } catch {
    throw new Error(`invalid usage record: ${instanceId}`);
  }
  const usage2 = usageRecord(raw);
  if (!usage2 || usage2.run_id !== runId || usage2.instance_id !== instanceId) throw new Error(`invalid usage record: ${instanceId}`);
  return usage2;
}
function millis(events, from, to) {
  const a = events.find((item) => item.event_name === from);
  const b = events.find((item) => item.event_name === to);
  if (!a || !b) return null;
  const value = Date.parse(b.at) - Date.parse(a.at);
  return value >= 0 ? value : null;
}
function rate(count, total) {
  return total === 0 ? 0 : count / total;
}
function summarizeTaskCellTelemetry(input) {
  const events = readTaskCellLifecycleEvents(input);
  const byInstance = /* @__PURE__ */ new Map();
  for (const event of events) {
    const list = byInstance.get(event.instance_id);
    if (list) list.push(event);
    else byInstance.set(event.instance_id, [event]);
  }
  const instances = [];
  let duplicateCount = 0;
  for (const [instanceId, raw] of byInstance) {
    const ordered = [...raw].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const first = ordered[0];
    const metadata = ordered.find((item) => item.event_name === "spawn_started") ?? first;
    const terminals = ordered.filter((item) => TERMINAL_EVENTS.has(item.event_name));
    const terminal = terminals.at(-1) ?? null;
    const spawnCount = ordered.filter((item) => item.event_name === "spawn_started").length;
    if (spawnCount > 1) duplicateCount += spawnCount - 1;
    const usage2 = readUsage(input.cwd, input.runId, instanceId);
    const degradation = [...new Set(ordered.flatMap((item) => item.degradation_reasons))].sort();
    instances.push({
      run_id: first.run_id,
      cell_id: first.cell_id,
      logical_task_id: first.logical_task_id,
      task_run_id: first.task_run_id,
      attempt: first.attempt,
      attempt_id: first.attempt_id,
      instance_id: instanceId,
      substrate: first.substrate,
      mechanics_mode: first.mechanics_mode,
      degradation_reasons: degradation,
      latency_ms: {
        spawn: millis(ordered, "spawn_started", "spawned"),
        ready: millis(ordered, "spawned", "ready"),
        assign: millis(ordered, "ready", "assignment_delivered"),
        ack: millis(ordered, "assignment_delivered", "assignment_acknowledged"),
        handoff: millis(ordered, "running", "handoff_submitted"),
        accept: millis(ordered, "handoff_validated", "handoff_accepted"),
        terminate: millis(ordered, "termination_started", terminal?.event_name ?? "terminated")
      },
      bundle: {
        specialist_type_hash: metadata.specialist_type_hash ?? null,
        specialist_profile_hash: metadata.specialist_profile_hash ?? null,
        context_bundle_hash: metadata.context_bundle_hash ?? null,
        host_capabilities_hash: metadata.host_capabilities_hash ?? null,
        projection_hash: metadata.projection_hash ?? null,
        context_bundle_bytes: metadata.context_bundle_bytes ?? null
      },
      usage: usage2 ? { status: "measured", tokens: usage2.tokens, cost_usd: usage2.cost_usd, source: usage2.source, measured_at: usage2.measured_at } : { status: "unavailable", tokens: null, cost_usd: null, reason: "no measured usage record" },
      terminal_event: terminal ? terminal.event_name : null,
      orphaned: ordered.some((item) => item.event_name === "orphaned"),
      leaked: terminal === null
    });
  }
  instances.sort((a, b) => a.instance_id.localeCompare(b.instance_id));
  const total = instances.length;
  const measured = instances.filter((item) => item.usage.status === "measured");
  const attemptsByTask = /* @__PURE__ */ new Map();
  for (const item of instances) attemptsByTask.set(item.logical_task_id, Math.max(attemptsByTask.get(item.logical_task_id) ?? 0, item.attempt));
  const retryCount = instances.filter((item) => item.attempt > 1).length;
  const rejectionCount = instances.filter((item) => item.terminal_event === "rejected").length;
  const timeoutCount = instances.filter((item) => item.terminal_event === "timed_out").length;
  const orphanCount = instances.filter((item) => item.orphaned).length;
  const leakCount = instances.filter((item) => item.leaked).length;
  const successCount = instances.filter((item) => item.terminal_event === "terminated" || item.terminal_event === "reaped").length;
  return {
    schema_version: "guild.task_cell_telemetry_summary.v1",
    run_id: input.runId,
    ok: total > 0 && measured.length === total && duplicateCount === 0 && orphanCount === 0 && leakCount === 0,
    instances,
    totals: {
      instances: total,
      tokens: measured.length === total ? measured.reduce((sum, item) => sum + (item.usage.status === "measured" ? item.usage.tokens : 0), 0) : null,
      cost_usd: measured.length === total ? measured.reduce((sum, item) => sum + (item.usage.status === "measured" ? item.usage.cost_usd : 0), 0) : null
    },
    rates: {
      success: rate(successCount, total),
      retry: rate(retryCount, total),
      rejection: rate(rejectionCount, total),
      timeout: rate(timeoutCount, total),
      duplicate: rate(duplicateCount, total),
      orphan: rate(orphanCount, total),
      leak: rate(leakCount, total)
    }
  };
}

// src/domains/telemetry/analysis/run-analysis.ts
var fs20 = __toESM(require("node:fs"));
var path23 = __toESM(require("node:path"));

// src/domains/telemetry/analysis/run-analysis-records.ts
var crypto8 = __toESM(require("node:crypto"));
var fs18 = __toESM(require("node:fs"));
var path21 = __toESM(require("node:path"));
var SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
var RESERVED_RECOMMENDATION_SOURCE_IDS = /* @__PURE__ */ new Set(["activity", "queue"]);
var REQUIRED_COVERAGE = Object.freeze(["prompt", "agent", "tool", "phase", "loop", "gate", "close"]);
var COMPLETENESS_REQUIREMENTS = Object.freeze(["run identity", "plugin-config-snapshot.json", "trace parseability", "trace validity", ...REQUIRED_COVERAGE]);
var DETECTOR_IDS = Object.freeze([
  "clarification",
  "instruction_following",
  "knowledge_memory",
  "outcome_quality",
  "prompt_action_latency",
  "recommendation_scope",
  "redundant_prompt",
  "repeated_mistake",
  "steering",
  "tool_coverage",
  "usage_outlier",
  "workflow_churn"
]);
var USAGE_METRICS = Object.freeze(["input", "output", "cached", "cost_usd", "duration_ms"]);
function asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function scalar(record, key) {
  const value = record[key];
  return typeof value === "string" && value !== "null" && value.length > 0 ? value : null;
}
function sha2564(value) {
  return crypto8.createHash("sha256").update(value).digest("hex");
}
function stableId(prefix, material) {
  return `${prefix}-${sha2564(material).slice(0, 16)}`;
}
function assertSafeId(value, label) {
  if (!SAFE_ID.test(value) || value === "." || value === "..") {
    throw new Error(`${label} must be one safe path component`);
  }
}
function assertRecommendationSourceId(value, label) {
  assertSafeId(value, label);
  if (RESERVED_RECOMMENDATION_SOURCE_IDS.has(value.toLowerCase())) {
    throw new Error(`${label} is reserved by the recommendation store`);
  }
}
function runDir(root, runId) {
  assertSafeId(runId, "run id");
  const resolvedRoot = path21.resolve(root);
  const runs = path21.join(durableGuildDir(resolvedRoot), "runs");
  const candidate = locateRunDir(resolvedRoot, runId)?.dir ?? path21.join(runs, runId);
  try {
    if (fs18.lstatSync(runs).isSymbolicLink() || fs18.lstatSync(path21.dirname(candidate)).isSymbolicLink() || fs18.lstatSync(candidate).isSymbolicLink()) {
      throw new Error(`run input path contains a symlink: ${candidate}`);
    }
    const realRoot2 = fs18.realpathSync(resolvedRoot);
    const realCandidate = fs18.realpathSync(candidate);
    if (!fs18.statSync(realCandidate).isDirectory() || !realCandidate.startsWith(`${realRoot2}${path21.sep}`)) {
      throw new Error(`run input escapes project root: ${candidate}`);
    }
    return realCandidate;
  } catch (error) {
    if (error instanceof Error && /symlink|escapes/.test(error.message)) throw error;
    throw new Error(`run input is not a contained directory: ${candidate}`);
  }
}
function resolveContainedFile(base, relativeRef) {
  if (path21.isAbsolute(relativeRef)) return null;
  const resolvedBase = path21.resolve(base);
  const resolved = path21.resolve(resolvedBase, relativeRef);
  if (resolved !== resolvedBase && !resolved.startsWith(`${resolvedBase}${path21.sep}`)) return null;
  try {
    const realBase = fs18.realpathSync(resolvedBase);
    const real = fs18.realpathSync(resolved);
    if (real !== realBase && !real.startsWith(`${realBase}${path21.sep}`)) return null;
    return fs18.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}
function resolveRunInputFile(base, relativeRef) {
  if (path21.isAbsolute(relativeRef)) throw new Error(`run input ref must be relative: ${relativeRef}`);
  const resolvedBase = path21.resolve(base);
  const resolved = path21.resolve(resolvedBase, relativeRef);
  if (resolved !== resolvedBase && !resolved.startsWith(`${resolvedBase}${path21.sep}`)) {
    throw new Error(`run input escapes its run directory: ${relativeRef}`);
  }
  const relative10 = path21.relative(resolvedBase, resolved);
  let cursor = resolvedBase;
  try {
    for (const component of relative10.split(path21.sep).filter(Boolean)) {
      cursor = path21.join(cursor, component);
      if (fs18.lstatSync(cursor).isSymbolicLink()) {
        throw new Error(`run input path contains a symlink: ${cursor}`);
      }
    }
    const realBase = fs18.realpathSync(resolvedBase);
    const real = fs18.realpathSync(resolved);
    if (real !== realBase && !real.startsWith(`${realBase}${path21.sep}`)) {
      throw new Error(`run input escapes its run directory: ${relativeRef}`);
    }
    if (!fs18.statSync(real).isFile()) throw new Error(`run input is not a regular file: ${resolved}`);
    return real;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
function readText(file) {
  try {
    return fs18.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}
function assertOutputContained(root, file) {
  const resolvedRoot = path21.resolve(root);
  const resolvedFile = path21.resolve(file);
  if (resolvedFile !== resolvedRoot && !resolvedFile.startsWith(`${resolvedRoot}${path21.sep}`)) {
    throw new Error(`analysis output escapes project root: ${resolvedFile}`);
  }
  const relative10 = path21.relative(resolvedRoot, resolvedFile);
  let cursor = resolvedRoot;
  for (const component of relative10.split(path21.sep).filter(Boolean)) {
    cursor = path21.join(cursor, component);
    try {
      if (fs18.lstatSync(cursor).isSymbolicLink()) {
        throw new Error(`analysis output path is not a contained regular file path because it contains a symlink: ${cursor}`);
      }
    } catch (error) {
      if (error.code === "ENOENT") break;
      throw error;
    }
  }
}
function atomicWrite2(root, file, contents) {
  assertOutputContained(root, file);
  fs18.mkdirSync(path21.dirname(file), { recursive: true });
  assertOutputContained(root, path21.dirname(file));
  const temp = `${file}.tmp-${process.pid}-${crypto8.randomUUID()}`;
  try {
    fs18.writeFileSync(temp, contents, { encoding: "utf8", mode: 384, flag: "wx" });
    fs18.renameSync(temp, file);
  } finally {
    try {
      fs18.unlinkSync(temp);
    } catch {
    }
  }
}
function readLockOwner(root, file, schema) {
  const raw = readExistingContainedText(root, file);
  let owner;
  try {
    owner = asRecord(JSON.parse(raw ?? ""));
  } catch {
    throw new Error("recommendation store lock is malformed");
  }
  if (!hasOnlyKeys(owner, /* @__PURE__ */ new Set(["schema_version", "pid", "created_at"])) || owner["schema_version"] !== schema || !Number.isInteger(owner["pid"]) || Number(owner["pid"]) <= 0 || typeof owner["created_at"] !== "string" || !Number.isFinite(Date.parse(owner["created_at"]))) {
    throw new Error("recommendation store lock is malformed");
  }
  return owner;
}
function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === "ESRCH") return false;
    if (error.code === "EPERM") return true;
    throw error;
  }
}
function sameInode(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}
function unlinkOwnedLock(file, descriptor) {
  try {
    const held = fs18.fstatSync(descriptor);
    const current = fs18.lstatSync(file);
    if (sameInode(held, current)) fs18.unlinkSync(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
function withRecommendationLock(root, action) {
  const dir = path21.join(durableGuildDir(root), "recommendations");
  const lock = path21.join(dir, ".write.lock");
  const recovery = path21.join(dir, ".write.lock.recovery");
  assertOutputContained(root, lock);
  assertOutputContained(root, recovery);
  fs18.mkdirSync(dir, { recursive: true });
  assertOutputContained(root, dir);
  let descriptor;
  const open = (duringRecovery = false) => {
    if (!duringRecovery && fs18.existsSync(recovery)) throw new Error("recommendation store lock recovery is active");
    const opened = fs18.openSync(lock, "wx", 384);
    if (!duringRecovery && fs18.existsSync(recovery)) {
      unlinkOwnedLock(lock, opened);
      fs18.closeSync(opened);
      throw new Error("recommendation store lock recovery is active");
    }
    return opened;
  };
  try {
    descriptor = open();
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const original = fs18.lstatSync(lock);
    const owner = readLockOwner(root, lock, "guild.recommendation_lock.v1");
    if (processIsAlive(owner.pid)) throw new Error("recommendation store is locked by another writer");
    let recoveryDescriptor;
    try {
      recoveryDescriptor = fs18.openSync(recovery, "wx", 384);
    } catch (recoveryError) {
      if (recoveryError.code !== "EEXIST") throw recoveryError;
      readLockOwner(root, recovery, "guild.recommendation_lock_recovery.v1");
      throw new Error("recommendation store lock recovery is active");
    }
    fs18.writeFileSync(recoveryDescriptor, JSON.stringify({
      schema_version: "guild.recommendation_lock_recovery.v1",
      pid: process.pid,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    }) + "\n");
    try {
      const current = fs18.lstatSync(lock);
      const currentOwner = readLockOwner(root, lock, "guild.recommendation_lock.v1");
      if (!sameInode(original, current) || processIsAlive(currentOwner.pid)) {
        throw new Error("recommendation store lock changed during stale recovery");
      }
      fs18.unlinkSync(lock);
      descriptor = open(true);
    } finally {
      try {
        unlinkOwnedLock(recovery, recoveryDescriptor);
      } finally {
        fs18.closeSync(recoveryDescriptor);
      }
    }
  }
  fs18.writeFileSync(descriptor, JSON.stringify({
    schema_version: "guild.recommendation_lock.v1",
    pid: process.pid,
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  }) + "\n");
  try {
    recoverPendingTransaction(root);
    return action();
  } finally {
    try {
      unlinkOwnedLock(lock, descriptor);
    } finally {
      fs18.closeSync(descriptor);
    }
  }
}
var RECOMMENDATION_SCOPES = sealSet(["plugin", "project"]);
var RECOMMENDATION_STATUSES = sealSet(["proposed", "accepted", "filed", "queued", "rejected", "implemented", "superseded"]);
var RECOMMENDATION_KINDS = /* @__PURE__ */ new Set([
  "bug_report",
  "feature_request",
  "telemetry_gap",
  "workflow_engine_gap",
  "tooling_gap",
  "docs_sync_gap",
  "create_skill",
  "evolve_skill",
  "create_agent",
  "update_workflow",
  "update_knowledge",
  "change_settings",
  "clarify_prompt_contract"
]);
var CONFIDENCE_VALUES = /* @__PURE__ */ new Set(["low", "medium", "high"]);
var SEVERITY_VALUES = sealSet(["low", "medium", "high"]);
var FINDING_KINDS = sealSet(["instruction_violation", "repeated_failure", "runaway_repetition", "tool_gap", "workflow_churn", "prompt_inefficiency", "telemetry_gap"]);
var PLUGIN_RECOMMENDATION_KINDS = /* @__PURE__ */ new Set([
  "bug_report",
  "feature_request",
  "telemetry_gap",
  "workflow_engine_gap",
  "tooling_gap",
  "docs_sync_gap"
]);
var PROJECT_RECOMMENDATION_KINDS = /* @__PURE__ */ new Set([
  "create_skill",
  "evolve_skill",
  "create_agent",
  "update_workflow",
  "update_knowledge",
  "change_settings",
  "clarify_prompt_contract"
]);
var RECOMMENDATION_KEYS = /* @__PURE__ */ new Set([
  "schema_version",
  "id",
  "source_id",
  "source_analysis_id",
  "scope",
  "kind",
  "confidence",
  "severity",
  "evidence_refs",
  "evidence_signature",
  "affected_runs",
  "proposed_action",
  "suggested_owner",
  "next_action",
  "requires_user_approval",
  "status",
  "routing"
]);
var ROUTING_KEYS = /* @__PURE__ */ new Set(["action", "requires_user_approval", "target"]);
function stringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.length > 0);
}
function validEvidenceRef(value) {
  if (!value.startsWith(`${GUILD_DIR_NAME}/`) || value.includes("\\") || /[\0\r\n]/.test(value)) return false;
  const filePart = value.split("#", 1)[0];
  const normalized = path21.posix.normalize(filePart);
  return normalized === filePart && !normalized.split("/").includes("..");
}
function evidenceRunId(value) {
  const match = /^\.guild\/runs\/([^/]+)\//.exec(value.split("#", 1)[0]);
  return match?.[1] ?? null;
}
function assertEvidenceFiles(root, item, label) {
  for (const ref of item.evidence_refs) {
    const file = ref.split("#", 1)[0];
    if (resolveContainedFile(root, file) === null) {
      throw new Error(`${label}.evidence_refs must resolve to contained regular files: ${ref}`);
    }
  }
}
function evidenceSignature(scope, kind, refs) {
  return sha2564([scope, kind, ...[...refs].sort()].join("\n"));
}
function assertRecommendation(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  const item = value;
  const scope = item["scope"];
  const routing = item["routing"];
  if (!hasOnlyKeys(item, RECOMMENDATION_KEYS)) throw new Error(`${label} contains unknown fields`);
  if (item["schema_version"] !== "guild.recommendation.v1") throw new Error(`${label}.schema_version is invalid`);
  if (typeof item["id"] !== "string" || !SAFE_ID.test(item["id"]) || item["id"] === "." || item["id"] === "..") {
    throw new Error(`${label}.id must be one safe path component`);
  }
  if (typeof item["source_id"] !== "string" || !SAFE_ID.test(item["source_id"]) || item["source_id"] === "." || item["source_id"] === ".." || RESERVED_RECOMMENDATION_SOURCE_IDS.has(item["source_id"].toLowerCase())) {
    throw new Error(`${label}.source_id must be one safe path component`);
  }
  if (typeof item["source_analysis_id"] !== "string" || item["source_analysis_id"].length > 256 || !/^[A-Za-z0-9][A-Za-z0-9:._-]*$/.test(item["source_analysis_id"])) {
    throw new Error(`${label}.source_analysis_id must be a safe analysis identifier`);
  }
  if (typeof scope !== "string" || !RECOMMENDATION_SCOPES.has(scope)) throw new Error(`${label}.scope is invalid`);
  if (typeof item["kind"] !== "string" || !RECOMMENDATION_KINDS.has(item["kind"])) throw new Error(`${label}.kind is invalid`);
  const kind = item["kind"];
  if (scope === "plugin" && !PLUGIN_RECOMMENDATION_KINDS.has(kind) || scope === "project" && !PROJECT_RECOMMENDATION_KINDS.has(kind)) {
    throw new Error(`${label}.kind is not authorized for ${scope} scope`);
  }
  if (typeof item["confidence"] !== "string" || !CONFIDENCE_VALUES.has(item["confidence"])) throw new Error(`${label}.confidence is invalid`);
  if (typeof item["severity"] !== "string" || !SEVERITY_VALUES.has(item["severity"])) throw new Error(`${label}.severity is invalid`);
  if (!stringArray(item["evidence_refs"]) || item["evidence_refs"].length === 0 || !item["evidence_refs"].every(validEvidenceRef)) {
    throw new Error(`${label}.evidence_refs must contain safe .guild refs`);
  }
  if (!stringArray(item["affected_runs"]) || item["affected_runs"].length === 0 || !item["affected_runs"].every((id2) => SAFE_ID.test(id2) && id2 !== "." && id2 !== "..")) {
    throw new Error(`${label}.affected_runs must contain safe run ids`);
  }
  if (!item["affected_runs"].every((runId) => item["evidence_refs"].some((ref) => evidenceRunId(ref) === runId)) || !item["evidence_refs"].every((ref) => item["affected_runs"].includes(evidenceRunId(ref) ?? ""))) {
    throw new Error(`${label}.affected_runs must be bound to run evidence refs`);
  }
  const expectedSignature = evidenceSignature(scope, kind, item["evidence_refs"]);
  if (item["evidence_signature"] !== expectedSignature) throw new Error(`${label}.evidence_signature does not match its evidence`);
  if (typeof item["proposed_action"] !== "string" || item["proposed_action"].trim().length === 0 || /[\0]/.test(item["proposed_action"])) {
    throw new Error(`${label}.proposed_action must be non-empty`);
  }
  const expected = routingForScope(scope);
  if (item["suggested_owner"] !== (scope === "plugin" ? "guild-plugin" : "project") || item["next_action"] !== expected.action || item["requires_user_approval"] !== true || routing === null || typeof routing !== "object" || Array.isArray(routing) || !hasOnlyKeys(routing, ROUTING_KEYS) || routing["action"] !== expected.action || routing["requires_user_approval"] !== true || routing["target"] !== expected.target) {
    throw new Error(`${label} routing does not match scope`);
  }
  if (typeof item["status"] !== "string" || !RECOMMENDATION_STATUSES.has(item["status"])) throw new Error(`${label}.status is invalid`);
}
function readExistingContainedText(root, file) {
  if (!fs18.existsSync(file)) return null;
  const relative10 = path21.relative(path21.resolve(root), path21.resolve(file));
  const contained = resolveContainedFile(root, relative10);
  if (contained === null) throw new Error(`recommendation input is not a contained regular file: ${file}`);
  return fs18.readFileSync(contained, "utf8");
}
function readRecommendationRecords(root, file, required, expectedSourceId, expectedSourceAnalysisId) {
  const raw = readExistingContainedText(root, file);
  if (raw === null) {
    if (required) throw new Error(`recommendation source does not exist: ${file}`);
    return [];
  }
  const records = [];
  const ids = /* @__PURE__ */ new Set();
  const signatures = /* @__PURE__ */ new Set();
  for (const [index, line] of raw.split(/\r?\n/).entries()) {
    if (line.trim().length === 0) continue;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`recommendation record line ${index + 1} is not valid JSON`);
    }
    assertRecommendation(value, `recommendation record line ${index + 1}`);
    assertEvidenceFiles(root, value, `recommendation record line ${index + 1}`);
    if (expectedSourceId !== void 0 && value.source_id !== expectedSourceId) {
      throw new Error(`recommendation record line ${index + 1}.source_id does not match ${expectedSourceId}`);
    }
    if (expectedSourceAnalysisId !== void 0 && value.source_analysis_id !== expectedSourceAnalysisId) {
      throw new Error(`recommendation record line ${index + 1}.source_analysis_id does not match its canonical artifact`);
    }
    if (ids.has(value.id)) throw new Error(`duplicate recommendation id: ${value.id}`);
    if (signatures.has(value.evidence_signature)) throw new Error(`duplicate evidence signature: ${value.evidence_signature}`);
    ids.add(value.id);
    signatures.add(value.evidence_signature);
    records.push(value);
  }
  return records;
}
function writeRecommendationRecords(root, file, records) {
  const sorted = [...records].sort((a, b) => a.id.localeCompare(b.id));
  const ids = /* @__PURE__ */ new Set();
  const signatures = /* @__PURE__ */ new Set();
  sorted.forEach((record, index) => {
    assertRecommendation(record, `recommendation ${index + 1}`);
    assertEvidenceFiles(root, record, `recommendation ${index + 1}`);
    if (ids.has(record.id)) throw new Error(`duplicate recommendation id: ${record.id}`);
    if (signatures.has(record.evidence_signature)) throw new Error(`duplicate evidence signature: ${record.evidence_signature}`);
    ids.add(record.id);
    signatures.add(record.evidence_signature);
  });
  atomicWrite2(root, file, sorted.map((item) => JSON.stringify(item)).join("\n") + (sorted.length > 0 ? "\n" : ""));
}
function assertGeneratedRecommendations(root, incoming, context) {
  const ids = /* @__PURE__ */ new Set();
  const signatures = /* @__PURE__ */ new Set();
  for (const [index, item] of incoming.entries()) {
    const label = `generated recommendation ${index + 1}`;
    assertRecommendation(item, label);
    assertEvidenceFiles(root, item, label);
    if (item.status !== "proposed") throw new Error(`${label}.status must be proposed before an authorized transition`);
    if (item.source_id !== context.sourceId) throw new Error(`${label}.source_id is not bound to its enclosing artifact`);
    if (item.source_analysis_id !== context.sourceAnalysisId) throw new Error(`${label}.source_analysis_id is not bound to its enclosing artifact`);
    if (!item.affected_runs.every((runId) => context.runIds.includes(runId))) throw new Error(`${label}.affected_runs are not bound to its enclosing artifact`);
    if (ids.has(item.id)) throw new Error(`duplicate recommendation id: ${item.id}`);
    if (signatures.has(item.evidence_signature)) throw new Error(`duplicate evidence signature: ${item.evidence_signature}`);
    ids.add(item.id);
    signatures.add(item.evidence_signature);
  }
}
function recommendationQueueKey(item) {
  return item.evidence_signature;
}
function preserveRecordedStatuses(root, file, incoming, targetSourceAnalysisId) {
  const sourceId = path21.basename(file, ".jsonl");
  const existing = readRecommendationRecords(root, file, false, sourceId);
  const queue = readRecommendationRecords(root, path21.join(durableGuildDir(root), "recommendations", "queue.jsonl"), false);
  const activity = readRecommendationActivity(root);
  const migrations = [];
  const persisted = [
    ...existing,
    ...queue.filter((record) => record.source_id === sourceId)
  ];
  const records = incoming.map((item) => {
    const latestActivity = [...activity].reverse().find((event) => event.scope === item.scope && event.evidence_signature === item.evidence_signature);
    const priorSource = latestActivity && latestActivity.source_id !== sourceId ? readRecommendationRecords(
      root,
      recommendationSourceFile(root, latestActivity.source_id),
      false,
      latestActivity.source_id,
      latestActivity.source_analysis_id
    ) : [];
    const candidates = [...existing, ...queue, ...priorSource].filter((record) => record.scope === item.scope && (record.id === item.id || recommendationQueueKey(record) === recommendationQueueKey(item)));
    const progressedCandidates = candidates.filter((record) => record.status !== "proposed");
    if (progressedCandidates.length > 0 && !latestActivity) {
      throw new Error(`progressed recommendation ${item.id} has no authorized activity trail`);
    }
    const corroboratingCandidates = latestActivity ? candidates.filter((record) => record.id === latestActivity.recommendation_id && record.source_id === latestActivity.source_id && record.source_analysis_id === latestActivity.source_analysis_id) : [];
    if (latestActivity && !corroboratingCandidates.some((record) => record.status === latestActivity.to_status)) {
      throw new Error(`recommendation ${item.id} activity is not corroborated by persisted source or queue state`);
    }
    if (latestActivity && corroboratingCandidates.some((record) => record.status !== "proposed" && record.status !== latestActivity.to_status)) {
      throw new Error(`recommendation ${item.id} status contradicts its authorized activity trail`);
    }
    const prior = latestActivity ? { id: latestActivity.recommendation_id, source_id: latestActivity.source_id, source_analysis_id: latestActivity.source_analysis_id, status: latestActivity.to_status } : candidates.find((record) => record.id === item.id) ?? candidates[0];
    if (item.status !== "proposed" || !prior || prior.status === "proposed") return item;
    const preserved = { ...item, status: prior.status };
    if (prior.id !== item.id || prior.source_id !== item.source_id || prior.source_analysis_id !== item.source_analysis_id) {
      migrations.push({ item: preserved, fromId: prior.id, fromSourceId: prior.source_id, fromSourceAnalysisId: prior.source_analysis_id });
    }
    return preserved;
  });
  const matched = new Set(records.flatMap((record) => [record.id, recommendationQueueKey(record)]));
  const historical = /* @__PURE__ */ new Map();
  for (const prior of persisted) {
    if (prior.status === "proposed" || matched.has(prior.id) || matched.has(recommendationQueueKey(prior))) continue;
    const key = `${prior.scope}:${recommendationQueueKey(prior)}`;
    const duplicate = historical.get(key);
    if (duplicate && duplicate.status !== prior.status) {
      throw new Error(`progressed recommendation ${prior.id} has contradictory persisted statuses`);
    }
    historical.set(key, prior);
  }
  for (const prior of historical.values()) {
    const latestActivity = [...activity].reverse().find((event) => event.scope === prior.scope && event.evidence_signature === prior.evidence_signature);
    if (!latestActivity || latestActivity.to_status !== prior.status || latestActivity.recommendation_id !== prior.id || latestActivity.source_id !== prior.source_id || latestActivity.source_analysis_id !== prior.source_analysis_id) {
      throw new Error(`progressed recommendation ${prior.id} is not corroborated by its authorized activity trail`);
    }
    const carried = {
      ...prior,
      source_id: sourceId,
      source_analysis_id: targetSourceAnalysisId
    };
    records.push(carried);
    matched.add(carried.id);
    matched.add(recommendationQueueKey(carried));
    if (prior.source_analysis_id !== targetSourceAnalysisId) {
      migrations.push({
        item: carried,
        fromId: prior.id,
        fromSourceId: prior.source_id,
        fromSourceAnalysisId: prior.source_analysis_id
      });
    }
  }
  return { records, migrations };
}
function upsertProjectQueue(root, incoming, explicitStatus = false) {
  const queue = path21.join(durableGuildDir(root), "recommendations", "queue.jsonl");
  const records = readRecommendationRecords(root, queue, false);
  if (records.some((item) => item.scope !== "project")) throw new Error("project recommendation queue contains a non-project record");
  for (const item of incoming.filter((candidate) => candidate.scope === "project")) {
    assertRecommendation(item, `queued recommendation ${item.id}`);
    const signature = recommendationQueueKey(item);
    const index = records.findIndex((record) => record.id === item.id || recommendationQueueKey(record) === signature);
    if (index === -1) {
      records.push(item);
    } else {
      const existing = records[index];
      records[index] = !explicitStatus && item.status === "proposed" && existing.status !== "proposed" ? { ...item, status: existing.status } : item;
    }
  }
  writeRecommendationRecords(root, queue, records);
  return queue;
}
function recommendationSourceFile(root, sourceId) {
  assertRecommendationSourceId(sourceId, "recommendation source id");
  return path21.join(durableGuildDir(root), "recommendations", `${sourceId}.jsonl`);
}
function canonicalSourceAnalysisId(root, sourceId) {
  const runArtifact = path21.join(durableGuildDir(root), "analysis", "runs", sourceId, "analysis.json");
  const comparisonArtifact = path21.join(durableGuildDir(root), "analysis", "comparisons", sourceId, "comparison.json");
  for (const [file, schema, idKey, analysisKey] of [
    [runArtifact, "guild.run_analysis.v1", "run_id", "analysis_id"],
    [comparisonArtifact, "guild.run_comparison.v1", "comparison_id", "comparison_id"]
  ]) {
    const raw = readExistingContainedText(root, file);
    if (raw === null) continue;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`canonical recommendation source is malformed: ${file}`);
    }
    const item = asRecord(parsed);
    if (item["schema_version"] !== schema || item[idKey] !== sourceId || typeof item[analysisKey] !== "string") {
      throw new Error(`canonical recommendation source identity is invalid: ${file}`);
    }
    return item[analysisKey];
  }
  throw new Error(`canonical recommendation source artifact does not exist for ${sourceId}`);
}
var RECOMMENDATION_ACTIVITY_KEYS = /* @__PURE__ */ new Set([
  "schema_version",
  "activity_id",
  "at",
  "source_id",
  "source_analysis_id",
  "recommendation_id",
  "previous_recommendation_id",
  "previous_source_id",
  "previous_source_analysis_id",
  "evidence_signature",
  "scope",
  "from_status",
  "to_status",
  "effect"
]);
var RECOMMENDATION_ACTIVITY_EFFECTS = /* @__PURE__ */ new Set([
  "plugin_draft_written",
  "project_proposal_queued",
  "recommendation_rejected",
  "status_recorded",
  "status_migrated"
]);
function authorizedProgressTransition(scope, from, to) {
  if (from === to) return true;
  return scope === "project" ? from === "queued" && (to === "implemented" || to === "superseded") : from === "accepted" && (to === "filed" || to === "implemented" || to === "superseded") || from === "filed" && (to === "implemented" || to === "superseded");
}
function activitySemantics(item) {
  const scope = item["scope"];
  const from = item["from_status"];
  const to = item["to_status"];
  const effect = item["effect"];
  if (effect === "plugin_draft_written") return scope === "plugin" && from === "proposed" && to === "accepted";
  if (effect === "project_proposal_queued") return scope === "project" && from === "proposed" && to === "queued";
  if (effect === "recommendation_rejected") return from === "proposed" && to === "rejected";
  if (effect === "status_recorded") return from !== to && authorizedProgressTransition(scope, from, to);
  return effect === "status_migrated" && from === to && typeof item["previous_recommendation_id"] === "string" && typeof item["previous_source_id"] === "string" && typeof item["previous_source_analysis_id"] === "string" && (item["previous_recommendation_id"] !== item["recommendation_id"] || item["previous_source_id"] !== item["source_id"] || item["previous_source_analysis_id"] !== item["source_analysis_id"]);
}
function readRecommendationActivity(root, allowPendingMigration = false) {
  const activity = path21.join(durableGuildDir(root), "recommendations", "activity.jsonl");
  const raw = readExistingContainedText(root, activity);
  if (raw === null) return [];
  const records = [];
  const ids = /* @__PURE__ */ new Set();
  const statusByEvidence = /* @__PURE__ */ new Map();
  for (const [index, line] of raw.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`recommendation activity line ${index + 1} is not valid JSON`);
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`recommendation activity line ${index + 1} must be an object`);
    const item = parsed;
    if (!hasOnlyKeys(item, RECOMMENDATION_ACTIVITY_KEYS) || item["schema_version"] !== "guild.recommendation_activity.v1" || typeof item["activity_id"] !== "string" || !SAFE_ID.test(item["activity_id"]) || ids.has(item["activity_id"]) || typeof item["at"] !== "string" || !Number.isFinite(Date.parse(item["at"])) || typeof item["source_id"] !== "string" || !SAFE_ID.test(item["source_id"]) || typeof item["source_analysis_id"] !== "string" || !/^[A-Za-z0-9][A-Za-z0-9:._-]*$/.test(item["source_analysis_id"]) || typeof item["recommendation_id"] !== "string" || !SAFE_ID.test(item["recommendation_id"]) || item["previous_recommendation_id"] !== void 0 && (typeof item["previous_recommendation_id"] !== "string" || !SAFE_ID.test(item["previous_recommendation_id"])) || item["previous_source_id"] !== void 0 && (typeof item["previous_source_id"] !== "string" || !SAFE_ID.test(item["previous_source_id"])) || item["previous_source_analysis_id"] !== void 0 && (typeof item["previous_source_analysis_id"] !== "string" || !/^[A-Za-z0-9][A-Za-z0-9:._-]*$/.test(item["previous_source_analysis_id"])) || typeof item["evidence_signature"] !== "string" || !/^[a-f0-9]{64}$/.test(item["evidence_signature"]) || typeof item["scope"] !== "string" || !RECOMMENDATION_SCOPES.has(item["scope"]) || typeof item["from_status"] !== "string" || !RECOMMENDATION_STATUSES.has(item["from_status"]) || typeof item["to_status"] !== "string" || !RECOMMENDATION_STATUSES.has(item["to_status"]) || typeof item["effect"] !== "string" || !RECOMMENDATION_ACTIVITY_EFFECTS.has(item["effect"]) || !activitySemantics(item)) {
      throw new Error(`recommendation activity line ${index + 1} violates guild.recommendation_activity.v1`);
    }
    const chainKey = `${item["scope"]}:${item["evidence_signature"]}`;
    const expectedFrom = statusByEvidence.get(chainKey) ?? "proposed";
    if (item["from_status"] !== expectedFrom) {
      throw new Error(`recommendation activity line ${index + 1} breaks the authorized transition chain`);
    }
    statusByEvidence.set(chainKey, item["to_status"]);
    ids.add(item["activity_id"]);
    records.push(item);
  }
  if (!allowPendingMigration) {
    for (const [chainKey, status] of statusByEvidence) {
      void status;
      const latest = [...records].reverse().find((event) => `${event.scope}:${event.evidence_signature}` === chainKey);
      if (latest.source_analysis_id !== canonicalSourceAnalysisId(root, latest.source_id)) {
        throw new Error(`recommendation activity chain ${chainKey} is not bound to its current canonical source analysis`);
      }
    }
  }
  return records;
}
function recordRecommendationActivity(root, sourceId, item, fromStatus, effect, previousRecommendationId, previousSourceId, previousSourceAnalysisId, deferFinalValidation = false) {
  if (fromStatus === item.status && effect !== "status_migrated") return;
  const activity = path21.join(durableGuildDir(root), "recommendations", "activity.jsonl");
  const records = readRecommendationActivity(root, effect === "status_migrated");
  const at = (/* @__PURE__ */ new Date()).toISOString();
  const event = {
    schema_version: "guild.recommendation_activity.v1",
    activity_id: stableId("activity", `${at}|${crypto8.randomUUID()}|${sourceId}|${item.id}`),
    at,
    source_id: sourceId,
    source_analysis_id: canonicalSourceAnalysisId(root, sourceId),
    recommendation_id: item.id,
    ...previousRecommendationId ? { previous_recommendation_id: previousRecommendationId } : {},
    ...previousSourceId ? { previous_source_id: previousSourceId } : {},
    ...previousSourceAnalysisId ? { previous_source_analysis_id: previousSourceAnalysisId } : {},
    evidence_signature: item.evidence_signature,
    scope: item.scope,
    from_status: fromStatus,
    to_status: item.status,
    effect
  };
  records.push(event);
  atomicWrite2(root, activity, records.map((record) => JSON.stringify(record)).join("\n") + "\n");
  if (!deferFinalValidation) readRecommendationActivity(root);
}
function restoreRecommendationFile(root, file, previous) {
  if (previous === null) {
    assertOutputContained(root, file);
    try {
      fs18.unlinkSync(file);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    return;
  }
  atomicWrite2(root, file, previous);
}
var TRANSACTION_JOURNAL_KEYS = /* @__PURE__ */ new Set(["schema_version", "transaction_id", "files"]);
var TRANSACTION_FILE_KEYS = /* @__PURE__ */ new Set(["path", "previous"]);
function isAnalyzerOwnedTransactionTarget(root, file) {
  const relative10 = path21.relative(path21.resolve(root), path21.resolve(file)).split(path21.sep).join("/");
  const parts = relative10.split("/");
  if (relative10 === `${GUILD_DIR_NAME}/recommendations/queue.jsonl` || relative10 === `${GUILD_DIR_NAME}/recommendations/activity.jsonl` || relative10 === `${GUILD_DIR_NAME}/analysis/comparisons/index.json`) return true;
  if (parts.length === 3 && parts[0] === GUILD_DIR_NAME && parts[1] === "recommendations" && parts[2].endsWith(".jsonl") && SAFE_ID.test(parts[2].slice(0, -".jsonl".length))) return true;
  if (parts.length === 4 && parts[0] === GUILD_DIR_NAME && parts[1] === "recommendations" && parts[2] === "drafts" && parts[3].endsWith(".md") && SAFE_ID.test(parts[3].slice(0, -3))) return true;
  if (parts.length === 5 && parts[0] === GUILD_DIR_NAME && parts[1] === "analysis" && parts[2] === "runs" && SAFE_ID.test(parts[3]) && ["analysis.json", "analysis.md"].includes(parts[4])) return true;
  return parts.length === 5 && parts[0] === GUILD_DIR_NAME && parts[1] === "analysis" && parts[2] === "comparisons" && SAFE_ID.test(parts[3]) && ["comparison.json", "comparison.md"].includes(parts[4]);
}
function assertAnalyzerOwnedTransactionTarget(root, file) {
  assertOutputContained(root, file);
  if (!isAnalyzerOwnedTransactionTarget(root, file)) {
    throw new Error(`recommendation transaction target is not analyzer-owned: ${file}`);
  }
}
function transactionJournalPath(root) {
  return path21.resolve(durableGuildDir(root), "recommendations", ".transaction.json");
}
function removeTransactionJournal(root) {
  const journal = transactionJournalPath(root);
  assertOutputContained(root, journal);
  try {
    fs18.unlinkSync(journal);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
function recoverPendingTransaction(root) {
  const journal = transactionJournalPath(root);
  const raw = readExistingContainedText(root, journal);
  if (raw === null) return;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("recommendation transaction journal is malformed");
  }
  const item = asRecord(parsed);
  if (!hasOnlyKeys(item, TRANSACTION_JOURNAL_KEYS) || item["schema_version"] !== "guild.recommendation_transaction.v1" || typeof item["transaction_id"] !== "string" || !SAFE_ID.test(item["transaction_id"]) || !Array.isArray(item["files"])) throw new Error("recommendation transaction journal violates guild.recommendation_transaction.v1");
  const restored = /* @__PURE__ */ new Set();
  const validated = [];
  for (const [index, value] of item["files"].entries()) {
    const entry = asRecord(value);
    if (!hasOnlyKeys(entry, TRANSACTION_FILE_KEYS) || typeof entry["path"] !== "string" || path21.isAbsolute(entry["path"]) || entry["path"].split(/[\\/]/).includes("..") || entry["previous"] !== null && typeof entry["previous"] !== "string") {
      throw new Error(`recommendation transaction journal file ${index + 1} is invalid`);
    }
    const file = path21.resolve(root, entry["path"]);
    assertAnalyzerOwnedTransactionTarget(root, file);
    if (file === journal || restored.has(file)) throw new Error("recommendation transaction journal contains a duplicate or self reference");
    restored.add(file);
    validated.push({ file, previous: entry["previous"] });
  }
  for (const entry of validated) restoreRecommendationFile(root, entry.file, entry.previous);
  removeTransactionJournal(root);
}
function withFileTransaction(root, files, action) {
  const journal = transactionJournalPath(root);
  const unique = [...new Set(files.map((file) => path21.resolve(file)))];
  if (unique.includes(journal)) throw new Error("transaction targets must not include the transaction journal");
  const record = {
    schema_version: "guild.recommendation_transaction.v1",
    transaction_id: stableId("transaction", `${(/* @__PURE__ */ new Date()).toISOString()}|${crypto8.randomUUID()}`),
    files: unique.map((file) => {
      assertAnalyzerOwnedTransactionTarget(root, file);
      return { path: path21.relative(path21.resolve(root), file), previous: readExistingContainedText(root, file) };
    })
  };
  atomicWrite2(root, journal, JSON.stringify(record, null, 2) + "\n");
  try {
    const result2 = action();
    removeTransactionJournal(root);
    return result2;
  } catch (error) {
    const rollbackErrors = [];
    for (const entry of record.files) {
      try {
        restoreRecommendationFile(root, path21.resolve(root, entry.path), entry.previous);
      } catch (rollbackError) {
        rollbackErrors.push(String(rollbackError));
      }
    }
    if (rollbackErrors.length === 0) removeTransactionJournal(root);
    if (rollbackErrors.length > 0) throw new Error(`recommendation transaction failed and recovery is pending: ${rollbackErrors.join("; ")}`);
    throw error;
  }
}
function rewriteRecommendation(root, sourceId, recommendationId, status, effect) {
  assertSafeId(recommendationId, "recommendation id");
  const source = recommendationSourceFile(root, sourceId);
  const queue = path21.join(durableGuildDir(root), "recommendations", "queue.jsonl");
  const activity = path21.join(durableGuildDir(root), "recommendations", "activity.jsonl");
  const sourceBefore = readExistingContainedText(root, source);
  const queueBefore = readExistingContainedText(root, queue);
  const activityBefore = readExistingContainedText(root, activity);
  const records = readRecommendationRecords(root, source, true, sourceId, canonicalSourceAnalysisId(root, sourceId));
  readRecommendationRecords(root, queue, false);
  readRecommendationActivity(root);
  const index = records.findIndex((item) => item.id === recommendationId);
  if (index === -1) throw new Error(`recommendation ${recommendationId} was not found in ${sourceId}`);
  const fromStatus = records[index].status;
  const updated = { ...records[index], status };
  records[index] = updated;
  try {
    writeRecommendationRecords(root, source, records);
    if (updated.scope === "project") upsertProjectQueue(root, [updated], true);
    recordRecommendationActivity(root, sourceId, updated, fromStatus, effect);
  } catch (error) {
    const rollbackErrors = [];
    for (const [file, previous] of [[source, sourceBefore], [queue, queueBefore], [activity, activityBefore]]) {
      try {
        restoreRecommendationFile(root, file, previous);
      } catch (rollbackError) {
        rollbackErrors.push(String(rollbackError));
      }
    }
    if (rollbackErrors.length > 0) throw new Error(`recommendation transaction failed and rollback was incomplete: ${rollbackErrors.join("; ")}`);
    throw error;
  }
  return updated;
}
var V14_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
var ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
var V14_PHASES = /* @__PURE__ */ new Set(["brainstorm", "team-compose", "plan", "context", "execute", "review", "verify", "reflect"]);
var V14_LOOPS = /* @__PURE__ */ new Set(["L1", "L2", "L3", "L4", "security-review", "L-arch"]);
var DEGRADATION_KINDS = /* @__PURE__ */ new Set([
  "coordination.parallelism",
  "backend_rung",
  "dispatch.deferred",
  "feature_degraded",
  "degraded_retrieval",
  "tier_degraded",
  "degraded_reason"
]);
var V14_TOOLS = /* @__PURE__ */ new Set([
  "Read",
  "Write",
  "Edit",
  "Grep",
  "Glob",
  "Bash",
  "Agent",
  "Skill",
  "AskUserQuestion",
  "TaskCreate",
  "TaskUpdate",
  "TaskList",
  "WebFetch",
  "WebSearch",
  "NotebookEdit",
  "BashOutput",
  "KillShell"
]);
var HOOK_MIRROR_EVENTS = /* @__PURE__ */ new Set([
  "SessionStart",
  "SessionEnd",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "Notification",
  "Stop",
  "SubagentStop",
  "PreCompact",
  "TaskCreated",
  "TaskCompleted",
  "TeammateIdle",
  "loop_round_start",
  "loop_round_end",
  "codex_review_round"
]);
var LIFECYCLE_TRACE_KEYS = /* @__PURE__ */ new Set(["schema_version", "event_id", "event_name", "run_id", "at"]);
var DEGRADATION_TRACE_KEYS = /* @__PURE__ */ new Set(["schema_version", "event_type", "kind", "run_id", "ts", "degradation"]);
function nonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}
function integerAtLeast(value, minimum) {
  return typeof value === "number" && Number.isInteger(value) && value >= minimum;
}
function strings(value, keys) {
  return keys.every((key) => nonEmptyString(value[key]));
}
function noNullFields(value) {
  return Object.values(value).every((field) => field !== null);
}
function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every((key) => allowed.has(key));
}
function optionalStrings(value, keys) {
  return keys.every((key) => !(key in value) || typeof value[key] === "string");
}
function optionalNonNegativeIntegers(value, keys) {
  return keys.every((key) => !(key in value) || integerAtLeast(value[key], 0));
}
function validTokenBlock(value) {
  if (value === void 0) return true;
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  return ["input", "output", "cached", "cost_usd"].every(
    (key) => !(key in value) || typeof value[key] === "number" && Number.isFinite(value[key]) && Number(value[key]) >= 0
  );
}
function validCodexGate(value) {
  return typeof value === "string" && (["G-spec", "G-plan", "G-diagnose"].includes(value) || /^(?:G-lane):T[0-9]+[a-z]?-[a-z][a-z-]{0,32}$/.test(value));
}
function validV14Envelope(value, event) {
  return value["event"] === event && nonEmptyString(value["run_id"]) && typeof value["ts"] === "string" && V14_TIMESTAMP.test(value["ts"]);
}
function validateAnalyzerTraceRow(value) {
  const schema = value["schema_version"];
  if (schema === "guild.trace_event.v1") {
    const lifecycle = hasOnlyKeys(value, LIFECYCLE_TRACE_KEYS) && ["run_started", "run_closed"].includes(String(value["event_name"])) && strings(value, ["event_id", "run_id", "at"]) && ISO_TIMESTAMP.test(String(value["at"]));
    const degradationPayload = asRecord(value["degradation"]);
    const degradation = hasOnlyKeys(value, DEGRADATION_TRACE_KEYS) && value["event_type"] === "feature_degraded" && strings(value, ["kind", "run_id", "ts"]) && ISO_TIMESTAMP.test(String(value["ts"])) && DEGRADATION_KINDS.has(String(value["kind"])) && degradationPayload["kind"] === value["kind"];
    return { ok: lifecycle || degradation, implicitRun: false };
  }
  if (typeof schema === "string" && schema.startsWith("guild.trace.")) {
    if ("event" in value || "event_name" in value) return { ok: false, implicitRun: false };
    return { ok: validateGuildTraceEvent(value).ok, implicitRun: false };
  }
  if ("schema_version" in value) return { ok: false, implicitRun: false };
  if (!noNullFields(value)) return { ok: false, implicitRun: false };
  const event = value["event"];
  if (typeof event !== "string") return { ok: false, implicitRun: false };
  const isHookMirror = HOOK_MIRROR_EVENTS.has(event) && (event !== "loop_round_start" && event !== "loop_round_end" && event !== "codex_review_round" || !("run_id" in value));
  if (isHookMirror) {
    const common = typeof value["ts"] === "string" && V14_TIMESTAMP.test(value["ts"]) && typeof value["tool"] === "string" && typeof value["specialist"] === "string" && nonEmptyString(value["payload_digest"]) && typeof value["ok"] === "boolean" && integerAtLeast(value["ms"], 0) && optionalStrings(value, ["model", "prompt", "loop_layer", "loop_gate", "span_id", "parent_span_id", "tier", "payload_ref"]) && (!("loop_round" in value) || typeof value["loop_round"] === "number" && Number.isInteger(value["loop_round"])) && (!("loop_terminated" in value) || typeof value["loop_terminated"] === "boolean") && validTokenBlock(value["tokens"]);
    const details = event === "loop_round_start" ? V14_LOOPS.has(String(value["loop_layer"])) && integerAtLeast(value["loop_round"], 1) : event === "loop_round_end" ? V14_LOOPS.has(String(value["loop_layer"])) && integerAtLeast(value["loop_round"], 1) && typeof value["loop_terminated"] === "boolean" : event === "codex_review_round" ? validCodexGate(value["loop_gate"]) && integerAtLeast(value["loop_round"], 1) && typeof value["loop_terminated"] === "boolean" : true;
    const ok2 = common && details;
    return { ok: ok2, implicitRun: true };
  }
  if (!validV14Envelope(value, event)) return { ok: false, implicitRun: false };
  let ok = false;
  switch (event) {
    case "phase_start":
      ok = V14_PHASES.has(String(value["phase"]));
      break;
    case "phase_end":
      ok = V14_PHASES.has(String(value["phase"])) && integerAtLeast(value["duration_ms"], 0) && ["ok", "error", "escalated"].includes(String(value["status"]));
      break;
    case "specialist_dispatch":
      ok = strings(value, ["lane_id", "specialist", "task_id", "prompt_excerpt"]);
      break;
    case "specialist_receipt":
      ok = strings(value, ["lane_id", "specialist", "task_id", "receipt_path"]);
      break;
    case "loop_round_start":
      ok = nonEmptyString(value["lane_id"]) && V14_LOOPS.has(String(value["loop_layer"])) && integerAtLeast(value["round_number"], 1) && integerAtLeast(value["cap"], 1) && Number(value["cap"]) <= 256;
      break;
    case "loop_round_end":
      ok = nonEmptyString(value["lane_id"]) && V14_LOOPS.has(String(value["loop_layer"])) && integerAtLeast(value["round_number"], 1) && ["satisfied", "malformed_termination", "cap_hit", "escalation", "error"].includes(String(value["terminated"])) && nonEmptyString(value["terminator"]);
      break;
    case "tool_call":
      ok = V14_TOOLS.has(String(value["tool"])) && typeof value["command_redacted"] === "string" && ["ok", "err", "n/a"].includes(String(value["status"])) && integerAtLeast(value["latency_ms"], 0) && typeof value["result_excerpt_redacted"] === "string" && optionalStrings(value, ["lane_id"]) && optionalNonNegativeIntegers(value, ["tokens_in", "tokens_out"]);
      break;
    case "hook_event":
      ok = HOOK_MIRROR_EVENTS.has(String(value["hook_name"])) && typeof value["payload_excerpt_redacted"] === "string" && integerAtLeast(value["latency_ms"], 0) && ["ok", "err"].includes(String(value["status"])) && optionalStrings(value, ["lane_id"]);
      break;
    case "gate_decision":
      ok = typeof value["gate"] === "string" && (["gate-1-spec", "gate-2-team", "gate-3-plan"].includes(value["gate"]) || /^(?:mid-execution-decision):[a-z][a-z0-9-]{0,63}$/.test(value["gate"])) && ["approved", "rejected", "deferred"].includes(String(value["decision"])) && ["user", "auto-approve-mode"].includes(String(value["source"]));
      break;
    case "assumption_logged":
      ok = strings(value, ["lane_id", "specialist", "assumption_text"]);
      break;
    case "escalation":
      const offered = value["options_offered"];
      ok = ["cap_hit", "malformed_termination_x2", "restart_cap_hit"].includes(String(value["reason"])) && Array.isArray(offered) && ["force-pass", "extend-cap", "rework"].every((choice, index) => offered[index] === choice) && offered.length === 3 && ["force-pass", "extend-cap", "rework"].includes(String(value["user_choice"])) && optionalStrings(value, ["lane_id"]);
      break;
    case "codex_review_round":
      ok = validCodexGate(value["gate"]) && integerAtLeast(value["round_number"], 1) && Number(value["round_number"]) <= 5 && typeof value["terminated_by_satisfied"] === "boolean";
      break;
    default:
      ok = false;
  }
  return { ok, implicitRun: false };
}
function loadEvents(root, runId) {
  const dir = runDir(root, runId);
  const log = resolveRunInputFile(dir, path21.join("logs", "v1.4-events.jsonl"));
  const raw = log ? readText(log) ?? "" : "";
  const events = [];
  let parseErrors = 0;
  let invalidRecords = 0;
  raw.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    try {
      const parsed = JSON.parse(line);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        invalidRecords++;
        return;
      }
      const value = parsed;
      const validation = validateAnalyzerTraceRow(value);
      const eventRunId = value["run_id"];
      const sameRun = validation.implicitRun ? eventRunId === void 0 || eventRunId === runId : eventRunId === runId;
      if (!sameRun || !validation.ok) {
        invalidRecords++;
        return;
      }
      events.push({
        value,
        line: index + 1,
        ref: `${GUILD_DIR_NAME}/runs/${runId}/logs/v1.4-events.jsonl#line:${index + 1}`
      });
    } catch {
      parseErrors++;
    }
  });
  return { events, raw, parseErrors, invalidRecords };
}
function readConfigSnapshot(file, runId) {
  if (!file) return null;
  const raw = readText(file);
  if (raw === null) return null;
  try {
    const parsed = asRecord(JSON.parse(raw));
    if (parsed["schema_version"] !== "guild.plugin_config_snapshot.v1") return null;
    if (parsed["run_id"] !== runId) return null;
    if (typeof parsed["effective"] !== "object" || parsed["effective"] === null || Array.isArray(parsed["effective"])) return null;
    if (parsed["config_source_layers"] === void 0 || typeof parsed["config_source_layers"] !== "object" || parsed["config_source_layers"] === null || Array.isArray(parsed["config_source_layers"])) return null;
    const plugin = asRecord(parsed["plugin"]);
    if (!scalar(plugin, "version") || !scalar(plugin, "ref") || plugin["version"] === "unknown" || plugin["ref"] === "unknown") return null;
    const host = asRecord(parsed["host_adapter"]);
    if (!scalar(host, "requested") || !scalar(host, "resolved")) return null;
    const hashes = asRecord(parsed["registry_hashes"]);
    if (!("skills" in hashes) || !("agents" in hashes)) return null;
    if (!scalar(parsed, "command_surface_version")) return null;
    if (parsed["redaction_policy"] !== "scrubbed-config-v1") return null;
    if (typeof parsed["environment_capabilities"] !== "object" || parsed["environment_capabilities"] === null || Array.isArray(parsed["environment_capabilities"])) return null;
    return parsed;
  } catch {
    return null;
  }
}
var EVENT_CLASS_CATEGORY = Object.freeze({
  run_started: null,
  run_closed: "close",
  run_attachment_resolved: null,
  config_snapshot_written: null,
  prompt_received: "prompt",
  prompt_normalized: "prompt",
  clarifying_question_asked: "prompt",
  implementation_authorized: "gate",
  agent_dispatched: "agent",
  agent_prompt_sent: "agent",
  agent_response_received: "agent",
  agent_handoff_written: "agent",
  knowledge_lookup_started: "knowledge",
  knowledge_lookup_result: "knowledge",
  memory_lookup_started: "memory",
  memory_lookup_result: "memory",
  tool_call_started: "tool",
  tool_call_finished: "tool",
  tool_call_denied: "tool",
  tool_call_failed: "tool",
  loop_entered: "loop",
  loop_iteration: "loop",
  loop_exited: "loop",
  loop_cap_hit: "loop",
  phase_entered: "phase",
  phase_concluded: "phase",
  gate_started: "gate",
  gate_concluded: "gate",
  instruction_violation_detected: "steering",
  user_steering_received: "steering",
  correction_applied: "correction",
  repeated_failure_detected: "correction",
  recommendation_created: null,
  recommendation_routed: null,
  bug_report_prompted: null
});
function categoryOf(event) {
  const schema = event["schema_version"];
  if (schema === "guild.trace.analysis.v2") {
    const eventClass = event["event_class"];
    return EVENT_CLASS_CATEGORY[eventClass] ?? null;
  }
  if (schema === "guild.trace_event.v1") return event["event_name"] === "run_closed" ? "close" : null;
  if (schema === "guild.trace.dispatch.v1") return "agent";
  if (schema === "guild.trace.recall.v1") return "knowledge";
  if ("schema_version" in event) return null;
  if (event["event"] === "specialist_dispatch") return "agent";
  if (event["event"] === "tool_call") return "tool";
  if (event["event"] === "phase_start" || event["event"] === "phase_end") return "phase";
  if (event["event"] === "loop_round_start" || event["event"] === "loop_round_end") return "loop";
  if (event["event"] === "gate_decision" || event["event"] === "codex_review_round") return "gate";
  if (event["event"] === "UserPromptSubmit") return "prompt";
  return null;
}
function evidenceFor(events, category) {
  return events.filter((event) => categoryOf(event.value) === category).map((event) => event.ref);
}
function numeric(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}
function tokenUsage(events) {
  const specialists = /* @__PURE__ */ new Set();
  let input = 0;
  let output = 0;
  let cached = 0;
  let cost = 0;
  let llm = 0;
  let duration = 0;
  const semanticSpans = new Set(events.filter(({ value }) => value["schema_version"] === "guild.trace.analysis.v2").map(({ value }) => scalar(value, "span_id")).filter((value) => value !== null));
  for (const { value } of events) {
    const span = scalar(value, "span_id");
    if (value["schema_version"] !== "guild.trace.analysis.v2" && span && semanticSpans.has(span)) continue;
    const tokens = asRecord(value["tokens"]);
    const eventInput = numeric(tokens["input"]) + numeric(value["tokens_in"]);
    const eventOutput = numeric(tokens["output"]) + numeric(value["tokens_out"]);
    const eventCached = numeric(tokens["cached"]);
    const eventCost = numeric(tokens["cost_usd"]);
    input += eventInput;
    output += eventOutput;
    cached += eventCached;
    cost += eventCost;
    duration += numeric(value["duration_ms"]) + numeric(value["latency_ms"]);
    const specialist = scalar(value, "specialist") ?? scalar(value, "attribution_specialist") ?? (value["event_class"] === "agent_dispatched" ? scalar(value, "actor_id") : null);
    if (specialist) specialists.add(specialist);
    if (eventInput + eventOutput + eventCached > 0 || categoryOf(value) === "agent") llm++;
  }
  return {
    llm_event_count: llm,
    specialists_dispatched: [...specialists].sort(),
    tokens: { input, output, cached, total: input + output + cached, cost_usd: cost },
    duration_ms: duration
  };
}
function finding(analysisId, kind, severity, summary, evidenceRefs, signature) {
  return {
    id: stableId("finding", `${analysisId}|${kind}|${signature}`),
    kind,
    severity,
    summary,
    evidence_refs: [...new Set(evidenceRefs)].sort(),
    signature
  };
}
function routingForScope(scope) {
  return scope === "plugin" ? { action: "ask_user_before_filing", requires_user_approval: true, target: "guild-plugin" } : { action: "queue_proposal_only", requires_user_approval: true, target: "project-local" };
}

// src/domains/telemetry/analysis/run-analysis-detectors.ts
var fs19 = __toESM(require("node:fs"));
var path22 = __toESM(require("node:path"));
var DIAGNOSTICS_CONTRACT = "C-DETECTORS/v1";
var HASH_REF = /^sha256:[a-f0-9]{64}$/;
var SIDECAR_MAX_BYTES = 1024 * 1024;
var LONG_LATENCY_MS = 3e4;
var OUTLIER_MIN_COHORT = 5;
var REPEAT_THRESHOLD = 2;
var SUBSTANTIVE_CLASSES = ["tool_call_started", "tool_call_finished", "tool_call_failed", "tool_call_denied", "agent_dispatched", "agent_prompt_sent"];
var RESULT_CLASSES = ["agent_response_received", "agent_handoff_written", "tool_call_finished", "tool_call_failed"];
var INPUT_CHANGE_CLASSES = ["prompt_received", "implementation_authorized", "config_snapshot_written"];
var DENIAL_CAUSES = ["policy", "user", "host_unavailable", "capability_absent"];
var PROJECT_CAPABILITY_KINDS = Object.freeze({
  skill: "create_skill",
  agent: "create_agent",
  workflow: "update_workflow",
  knowledge: "update_knowledge",
  settings: "change_settings"
});
var PLUGIN_CAPABILITY_KINDS = Object.freeze({
  plugin_behavior: "tooling_gap",
  plugin_invariant: "bug_report"
});
var SIDECAR_CARRIERS = Object.freeze({
  "guild.analysis_declaration.v1": ["run_started", "implementation_authorized"],
  "guild.instruction_evidence.v1": ["gate_concluded"],
  "guild.outcome_record.v1": ["gate_concluded"],
  "guild.capability_evidence.v1": ["tool_call_denied", "tool_call_failed"],
  "guild.lookup_result.v1": ["knowledge_lookup_result", "memory_lookup_result"],
  "guild.prompt_context.v1": ["prompt_normalized", "agent_prompt_sent"],
  "guild.phase_cursor.v1": ["run_closed", "phase_concluded"]
});
var SIDECAR_CARRIER_CLASSES = new Set(Object.values(SIDECAR_CARRIERS).flat());
var arrayOf = (value, test) => Array.isArray(value) && value.every(test);
var keysOf = (...keys) => /* @__PURE__ */ new Set(["schema_version", "run_id", ...keys]);
var hashRef = (value) => typeof value === "string" && HASH_REF.test(value);
var runEvidenceRef = (runId) => (value) => typeof value === "string" && validEvidenceRef(value) && evidenceRunId(value) === runId;
var SIDECAR_VALIDATORS = Object.freeze({
  "guild.analysis_declaration.v1": (v) => {
    const instructions = Array.isArray(v["instructions"]) ? v["instructions"].map(asRecord) : null;
    return hasOnlyKeys(v, keysOf("assessed_input_hash", "assessed_input_ref", "instructions", "instructions_complete", "clarification_required_tasks", "required_phases")) && hashRef(v["assessed_input_hash"]) && nonEmptyString(v["assessed_input_ref"]) && instructions !== null && instructions.every((item) => hasOnlyKeys(item, /* @__PURE__ */ new Set(["instruction_id", "requirement_hash"])) && typeof item["instruction_id"] === "string" && SAFE_ID.test(item["instruction_id"]) && hashRef(item["requirement_hash"])) && new Set(instructions.map((item) => item["instruction_id"])).size === instructions.length && typeof v["instructions_complete"] === "boolean" && arrayOf(v["clarification_required_tasks"], nonEmptyString) && arrayOf(v["required_phases"], nonEmptyString);
  },
  "guild.instruction_evidence.v1": (v, runId) => hasOnlyKeys(v, keysOf("instruction_id", "requirement_hash", "verifier_kind", "verifier_ref", "result", "verified_input_hash", "verification_input_ref", "evidence_refs")) && typeof v["instruction_id"] === "string" && SAFE_ID.test(v["instruction_id"]) && hashRef(v["requirement_hash"]) && ["done_when", "configured_check", "review_gate"].includes(String(v["verifier_kind"])) && runEvidenceRef(runId)(v["verifier_ref"]) && ["passed", "failed", "unobservable"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) && nonEmptyString(v["verification_input_ref"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
  "guild.outcome_record.v1": (v) => hasOnlyKeys(v, keysOf("kind", "result", "verified_input_hash", "reopen_transitions", "findings_complete", "unresolved_finding_ids")) && ["review", "verify"].includes(String(v["kind"])) && ["passed", "failed"].includes(String(v["result"])) && hashRef(v["verified_input_hash"]) && integerAtLeast(v["reopen_transitions"], 0) && typeof v["findings_complete"] === "boolean" && arrayOf(v["unresolved_finding_ids"], (id2) => typeof id2 === "string" && SAFE_ID.test(id2)),
  "guild.capability_evidence.v1": (v, runId) => hasOnlyKeys(v, keysOf("action_signature", "owner", "capability_kind", "target", "evidence_refs")) && typeof v["action_signature"] === "string" && /^\S{1,256}$/.test(v["action_signature"]) && (v["owner"] === "project" && String(v["capability_kind"]) in PROJECT_CAPABILITY_KINDS || v["owner"] === "plugin" && String(v["capability_kind"]) in PLUGIN_CAPABILITY_KINDS) && typeof v["target"] === "string" && SAFE_ID.test(v["target"]) && arrayOf(v["evidence_refs"], runEvidenceRef(runId)),
  "guild.lookup_result.v1": (v, runId) => hasOnlyKeys(v, keysOf("outcome", "result_ref")) && ["hit", "miss"].includes(String(v["outcome"])) && runEvidenceRef(runId)(v["result_ref"]),
  "guild.prompt_context.v1": (v) => hasOnlyKeys(v, keysOf("prompt_hash", "context_hash", "retry_authorized")) && nonEmptyString(v["prompt_hash"]) && hashRef(v["context_hash"]) && typeof v["retry_authorized"] === "boolean",
  "guild.phase_cursor.v1": (v) => hasOnlyKeys(v, keysOf("visited_phases", "bypassed_phases")) && arrayOf(v["visited_phases"], nonEmptyString) && arrayOf(v["bypassed_phases"], nonEmptyString)
});
function canonicalJson3(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson3).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson3(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
function sortedUnique(values) {
  return [...new Set(values)].sort();
}
function readAdditiveInput(store, dir, runId, relative10) {
  const text = typeof relative10 === "string" ? relative10 : "";
  const candidate = text && !path22.isAbsolute(text) && !text.includes("#") ? `${GUILD_DIR_NAME}/runs/${runId}/${text}` : "";
  const ref = candidate && validEvidenceRef(candidate) && evidenceRunId(candidate) === runId ? candidate : `invalid-ref:${sha2564(String(relative10)).slice(0, 16)}`;
  const existing = store.get(ref);
  if (existing) return existing;
  let input = { entry: { ref, sha256: null, status: "rejected" }, bytes: null };
  if (ref.startsWith(`${GUILD_DIR_NAME}/`)) {
    let file = null;
    let unsafe = false;
    try {
      file = resolveRunInputFile(dir, text);
    } catch {
      unsafe = true;
    }
    if (!unsafe && file === null) input = { entry: { ref, sha256: null, status: "missing" }, bytes: null };
    if (!unsafe && file !== null && fs19.statSync(file).size <= SIDECAR_MAX_BYTES) {
      const bytes = fs19.readFileSync(file, "utf8");
      input = { entry: { ref, sha256: `sha256:${sha2564(bytes)}`, status: "consumed" }, bytes };
    }
  }
  store.set(ref, input);
  return input;
}
function readSidecars(store, dir, runId, events) {
  const sidecars = [];
  for (const event of events) {
    const value = event.value;
    if (value["schema_version"] !== "guild.trace.analysis.v2" || value["payload_ref"] === void 0 || !SIDECAR_CARRIER_CLASSES.has(String(value["event_class"]))) continue;
    const input = readAdditiveInput(store, dir, runId, value["payload_ref"]);
    if (input.bytes === null) continue;
    let record;
    try {
      record = asRecord(JSON.parse(input.bytes));
    } catch {
      if (input.entry.status === "consumed") input.entry.status = "unrecognized";
      continue;
    }
    const schema = String(record["schema_version"]);
    const validator = SIDECAR_VALIDATORS[schema];
    if (!validator) {
      if (input.entry.status === "consumed") input.entry.status = "unrecognized";
      continue;
    }
    if (record["run_id"] !== runId || !SIDECAR_CARRIERS[schema].includes(String(value["event_class"])) || !validator(record, runId)) {
      input.entry.status = "rejected";
      continue;
    }
    sidecars.push({ ref: input.entry.ref, schema, value: record, carrier: event });
  }
  return sidecars;
}
function actionGroups(events, runId) {
  const byRef = new Map(events.map((event) => [event.ref, event]));
  return collapseSpanTwins(events, runId).map((action) => {
    const rows = action.refs.map((ref) => byRef.get(ref)).filter((row) => row !== void 0).sort((a, b) => a.line - b.line);
    return { rows, refs: [...action.refs], line: rows[0]?.line ?? 0 };
  }).filter((group) => group.rows.length > 0).sort((a, b) => a.line - b.line);
}
var classOf = (event) => event.value["schema_version"] === "guild.trace.analysis.v2" ? String(event.value["event_class"]) : "";
var groupHas = (group, classes) => group.rows.some((row) => classes.includes(classOf(row)));
var rowsOf = (group, classes) => group.rows.filter((row) => classes.includes(classOf(row)));
function groupField(group, key) {
  for (const row of group.rows) {
    const value = scalar(row.value, key);
    if (value !== null) return value;
  }
  return null;
}
function rowTime(event) {
  const value = scalar(event.value, "ts") ?? scalar(event.value, "at");
  return value === null ? Number.NaN : Date.parse(value);
}
var isLegacyToolFailure = (event) => event.value["event"] === "tool_call" && event.value["status"] === "err";
var isFailureRow = (event) => isLegacyToolFailure(event) || ["tool_call_failed", "repeated_failure_detected"].includes(classOf(event));
function failureSignature(group) {
  const typed = group.rows.filter((row) => classOf(row) !== "");
  for (const row of [...typed.filter(isFailureRow), ...typed]) {
    const signature = scalar(row.value, "signature");
    if (signature !== null) return signature;
  }
  const legacy = group.rows.find(isLegacyToolFailure);
  return legacy ? [legacy.value["tool"], legacy.value["command_redacted"], legacy.value["result_excerpt_redacted"]].map(String).join("|") : null;
}
function toolActionKey(group) {
  const denied = rowsOf(group, ["tool_call_denied"])[0];
  if (denied) return String(denied.value["signature"]).split(":").slice(1).join(":") || null;
  for (const row of group.rows) {
    if (classOf(row) !== "" && scalar(row.value, "signature") !== null) return scalar(row.value, "signature");
  }
  const legacy = group.rows.find((row) => row.value["event"] === "tool_call");
  return legacy ? toolActionSignature(String(legacy.value["tool"]), String(legacy.value["command_redacted"])) : null;
}
function result(detector, state, value, refs, reason) {
  return { detector, state, value, evidence_refs: sortedUnique(refs), reason };
}
function boundInput(ctx, claimed, inputRef) {
  if (!ctx.declaration || claimed !== ctx.declaration.value["assessed_input_hash"]) return { bound: false, ref: null };
  if (inputRef === void 0) return { bound: true, ref: null };
  const input = readAdditiveInput(ctx.store, ctx.dir, ctx.runId, inputRef);
  return { bound: input.bytes !== null && input.entry.sha256 === claimed, ref: input.entry.ref };
}
function verifierCorroborates(ctx, sidecar) {
  const proof = sidecar.value;
  const verifier = ctx.events.find((event) => event.ref === proof["verifier_ref"]);
  if (!verifier || classOf(verifier) !== "gate_concluded") return false;
  const bound = verifier.ref === sidecar.carrier.ref || ctx.sidecars.some((other) => other.schema === "guild.instruction_evidence.v1" && other.carrier.ref === verifier.ref && other.value["instruction_id"] === proof["instruction_id"] && other.value["requirement_hash"] === proof["requirement_hash"] && other.value["verified_input_hash"] === proof["verified_input_hash"]);
  if (!bound) return false;
  return proof["result"] === "passed" && verifier.value["status"] === "ok" || proof["result"] === "failed" && verifier.value["status"] === "error";
}
function instructionProofs(ctx) {
  return ctx.sidecars.filter((item) => item.schema === "guild.instruction_evidence.v1").map((sidecar) => {
    const proof = sidecar.value;
    const binding = boundInput(ctx, proof["verified_input_hash"], proof["verification_input_ref"]);
    const valid = proof["result"] !== "unobservable" && binding.bound && verifierCorroborates(ctx, sidecar);
    return { sidecar, valid, refs: sortedUnique([sidecar.ref, String(proof["verifier_ref"]), ...binding.ref ? [binding.ref] : []]) };
  });
}
function detectInstructionFollowing(ctx) {
  const proofs = instructionProofs(ctx);
  const declared = ctx.declaration ? ctx.declaration.value["instructions"] : [];
  const violationRows = ctx.events.filter((event) => classOf(event) === "instruction_violation_detected");
  const checks = declared.map((item) => {
    const mine = proofs.filter(({ sidecar }) => sidecar.value["instruction_id"] === item.instruction_id && sidecar.value["requirement_hash"] === item.requirement_hash);
    const passed = mine.filter((proof) => proof.valid && proof.sidecar.value["result"] === "passed");
    const failed2 = mine.filter((proof) => proof.valid && proof.sidecar.value["result"] === "failed");
    const violations = violationRows.filter((event) => [item.instruction_id, `instruction:${item.instruction_id}`].includes(String(event.value["signature"])));
    const status = failed2.length > 0 || violations.length > 0 ? "violated" : passed.length > 0 ? "satisfied" : mine.length > 0 ? "ambiguous" : "unobservable";
    return {
      instruction_id: item.instruction_id,
      requirement_hash: item.requirement_hash,
      status,
      evidence_refs: sortedUnique([...violations.map((event) => event.ref), ...mine.flatMap((proof) => proof.sidecar.value["evidence_refs"])]),
      proof_refs: sortedUnique(mine.flatMap((proof) => proof.refs))
    };
  }).sort((a, b) => a.instruction_id.localeCompare(b.instruction_id));
  const typedViolationRefs = checks.filter((check) => check.status === "violated").flatMap((check) => [...check.evidence_refs, ...check.proof_refs]);
  const complete = ctx.declaration !== null && ctx.declaration.value["instructions_complete"] === true && checks.length > 0;
  const aggregate = typedViolationRefs.length > 0 || ctx.v1ViolationRefs.length > 0 ? "violated" : complete && checks.every((check) => check.status === "satisfied") ? "satisfied" : ctx.instructionObservableRefs.length > 0 || proofs.length > 0 ? "ambiguous" : "unobservable";
  const satisfiedRefs = aggregate === "satisfied" ? checks.flatMap((check) => [...check.evidence_refs, ...check.proof_refs, ctx.declaration.ref]) : [];
  const counts = Object.fromEntries(["satisfied", "violated", "ambiguous", "unobservable"].map((status) => [status, checks.filter((check) => check.status === status).length]));
  const reason = aggregate === "satisfied" || aggregate === "violated" ? null : ctx.declaration === null ? ctx.declarationReason ?? "no_instruction_declaration" : !complete ? "declared_scope_incomplete" : "missing_typed_proof";
  return {
    result: result("instruction_following", aggregate === "satisfied" || aggregate === "violated" ? "observed" : aggregate === "ambiguous" ? "ambiguous" : "unobservable", {
      aggregate,
      declared: checks.length,
      declared_complete: complete,
      counts,
      requirement_hashes: sortedUnique(checks.map((check) => check.requirement_hash))
    }, [...typedViolationRefs, ...ctx.v1ViolationRefs, ...satisfiedRefs, ...aggregate === "ambiguous" ? ctx.instructionObservableRefs : []], reason),
    checks,
    aggregate,
    typedViolationRefs,
    satisfiedRefs
  };
}
function detectRepeatedMistake(ctx, proofs) {
  const attempts = [];
  let unsignatured = 0;
  for (const group of ctx.groups) {
    if (group.rows.some(isFailureRow)) {
      const signature = failureSignature(group);
      if (signature === null) unsignatured++;
      else attempts.push({ signature, task: groupField(group, "task_id"), phase: groupField(group, "phase"), refs: group.refs, source: "failed_action" });
    } else if (groupHas(group, ["correction_applied"])) {
      attempts.push({ signature: groupField(group, "signature"), task: groupField(group, "task_id"), phase: groupField(group, "phase"), refs: group.refs, source: "correction_applied" });
    }
  }
  const verifierAttempts = /* @__PURE__ */ new Map();
  for (const proof of proofs.filter((item) => item.valid && item.sidecar.value["result"] === "failed")) {
    const signature = `instruction:${String(proof.sidecar.value["instruction_id"])}`;
    const group = ctx.groups.find((candidate) => candidate.refs.includes(proof.sidecar.carrier.ref));
    const key = `${signature}|${group ? group.refs[0] : proof.sidecar.carrier.ref}`;
    const prior = verifierAttempts.get(key);
    if (prior) {
      prior.refs = sortedUnique([...prior.refs, ...proof.refs]);
      continue;
    }
    verifierAttempts.set(key, { signature, task: scalar(proof.sidecar.carrier.value, "task_id"), phase: scalar(proof.sidecar.carrier.value, "phase"), refs: [...proof.refs], source: "failed_verifier" });
  }
  attempts.push(...verifierAttempts.values());
  const clusters = /* @__PURE__ */ new Map();
  for (const attempt of attempts) {
    const key = `${attempt.signature}|${attempt.task ?? "-"}|${attempt.phase ?? "-"}`;
    clusters.set(key, [...clusters.get(key) ?? [], attempt]);
  }
  const repeated = [...clusters.values()].filter((items) => items.length >= REPEAT_THRESHOLD).map((items) => ({
    signature: items[0].signature,
    task_id: items[0].task,
    phase: items[0].phase,
    attempts: items.length,
    sources: sortedUnique(items.map((item) => item.source)),
    refs: sortedUnique(items.flatMap((item) => item.refs))
  })).sort((a, b) => `${a.signature}|${a.task_id}|${a.phase}`.localeCompare(`${b.signature}|${b.task_id}|${b.phase}`));
  const state = attempts.length > 0 ? "observed" : "unobservable";
  const findings = repeated.filter((item) => item.sources.includes("failed_verifier")).map((item) => ({
    kind: "repeated_failure",
    severity: "high",
    summary: `The same failed verification recurred ${item.attempts} times.`,
    evidence_refs: item.refs,
    signature: item.signature
  }));
  return {
    findings,
    result: result(
      "repeated_mistake",
      state,
      { clusters: repeated, signed_attempts: attempts.length, unsignatured_failures: unsignatured },
      repeated.flatMap((item) => item.refs),
      state === "observed" ? null : unsignatured > 0 ? "absent_action_signature" : "no_failure_or_correction_evidence"
    )
  };
}
function detectSteering(ctx) {
  const interventions = ctx.groups.filter((group) => groupHas(group, ["user_steering_received"]));
  const bySignature = {};
  for (const group of interventions) {
    const signature = groupField(group, "signature") ?? "unknown";
    bySignature[signature] = (bySignature[signature] ?? 0) + 1;
  }
  return {
    result: result("steering", interventions.length > 0 ? "observed" : "unobservable", {
      interventions: interventions.length,
      by_signature: Object.fromEntries(Object.entries(bySignature).sort(([a], [b]) => a.localeCompare(b))),
      repeated: interventions.length >= REPEAT_THRESHOLD,
      necessity: "unobservable"
    }, interventions.flatMap((group) => group.refs), interventions.length > 0 ? null : "no_steering_classification")
  };
}
function firstSubstantive(ctx, after, matches, before = Number.POSITIVE_INFINITY) {
  return ctx.groups.find((group) => group.line > after && group.line < before && groupHas(group, SUBSTANTIVE_CLASSES) && matches(group)) ?? null;
}
function detectClarification(ctx) {
  const required = new Set(ctx.declaration ? ctx.declaration.value["clarification_required_tasks"] : []);
  const clarifications = ctx.groups.filter((group) => groupHas(group, ["clarifying_question_asked"]));
  const pairs = [];
  const findings = [];
  const refs = [];
  for (const group of clarifications) {
    const task = groupField(group, "task_id");
    const action = task === null ? null : firstSubstantive(ctx, 0, (candidate) => groupField(candidate, "task_id") === task);
    const order = task === null ? "uncorrelated" : action === null ? "no_action" : action.line < group.line ? "action_first" : "clarification_first";
    const declared = task !== null && required.has(task);
    const timing = !declared || order === "uncorrelated" ? "unknown" : order === "action_first" ? "late" : "timely";
    pairs.push({ task_id: task, order, constraint: declared ? "declared" : "undeclared", timing });
    if (timing === "unknown") continue;
    const evidence2 = [...group.refs, ...action?.refs ?? [], ctx.declaration.ref];
    refs.push(...evidence2);
    if (timing === "late") {
      findings.push({ kind: "prompt_inefficiency", severity: "low", summary: `A required clarification for task ${task} was asked after the first substantive action.`, evidence_refs: sortedUnique(evidence2), signature: `late-clarification:${task}` });
    }
  }
  const count = (timing) => pairs.filter((pair) => pair.timing === timing).length;
  const state = count("late") + count("timely") > 0 ? "observed" : pairs.length > 0 ? "ambiguous" : "unobservable";
  return {
    result: result(
      "clarification",
      state,
      { timely: count("timely"), late: count("late"), unknown: count("unknown"), pairs },
      state === "ambiguous" ? clarifications.flatMap((group) => group.refs) : refs,
      state === "observed" ? null : state === "ambiguous" ? "no_declared_clarification_constraint" : "no_clarification_correlation"
    ),
    findings
  };
}
function detectRedundantPrompt(ctx) {
  const contexts = new Map(ctx.sidecars.filter((item) => item.schema === "guild.prompt_context.v1").map((item) => [item.carrier.ref, item]));
  const prompts = ctx.groups.filter((group) => groupHas(group, ["prompt_normalized", "agent_prompt_sent"]));
  const last = /* @__PURE__ */ new Map();
  const candidates = /* @__PURE__ */ new Map();
  let unkeyed = 0;
  for (const group of prompts) {
    const row = rowsOf(group, ["prompt_normalized", "agent_prompt_sent"])[0];
    const context = contexts.get(row.ref);
    const promptHash = scalar(row.value, "prompt_hash");
    const task = groupField(group, "task_id");
    const phase = groupField(group, "phase");
    if (!context || context.value["prompt_hash"] !== promptHash || task === null || phase === null) {
      unkeyed++;
      continue;
    }
    const key = sha2564(canonicalJson3([promptHash, task, phase, context.value["context_hash"]])).slice(0, 16);
    const prior = last.get(key);
    last.set(key, group);
    if (!prior || context.value["retry_authorized"] === true) continue;
    const intervening = ctx.groups.some((candidate) => candidate.line > prior.line && candidate.line < group.line && groupHas(candidate, RESULT_CLASSES) && [null, task].includes(groupField(candidate, "task_id")));
    if (intervening) continue;
    candidates.set(key, sortedUnique([...candidates.get(key) ?? [], ...prior.refs, ...group.refs, context.ref]));
  }
  const clusters = [...candidates.entries()].map(([key, refs]) => ({ signature: `redundant-prompt:${key}`, refs })).sort((a, b) => a.signature.localeCompare(b.signature));
  const keyed = prompts.length - unkeyed;
  return {
    result: result(
      "redundant_prompt",
      keyed > 0 ? "observed" : "unobservable",
      { prompts: prompts.length, keyed, unkeyed, candidates: clusters.map((item) => item.signature) },
      clusters.flatMap((item) => item.refs),
      keyed > 0 ? null : prompts.length > 0 ? "missing_context_hash" : "no_normalized_prompts"
    ),
    findings: clusters.map((item) => ({ kind: "prompt_inefficiency", severity: "low", summary: "An identical prompt was resent against unchanged bound inputs without an intervening result.", evidence_refs: item.refs, signature: item.signature }))
  };
}
function detectPromptActionLatency(ctx) {
  const samples = [];
  const refs = [];
  let long = 0;
  let waits = 0;
  let malformed = 0;
  for (const group of ctx.groups.filter((candidate) => groupHas(candidate, ["prompt_received", "agent_prompt_sent"]))) {
    const prompt = rowsOf(group, ["prompt_received", "agent_prompt_sent"])[0];
    const span = scalar(prompt.value, "span_id");
    if (span === null) continue;
    const correlated = (candidate) => candidate.rows.some((row) => scalar(row.value, "parent_span_id") === span);
    const action = firstSubstantive(ctx, group.line, correlated);
    if (!action) continue;
    if (ctx.groups.some((candidate) => candidate.line > group.line && candidate.line < action.line && groupHas(candidate, ["clarifying_question_asked"]) && correlated(candidate))) {
      waits++;
      continue;
    }
    const elapsed = rowTime(action.rows[0]) - rowTime(prompt);
    if (!Number.isFinite(elapsed) || elapsed < 0) {
      malformed++;
      continue;
    }
    samples.push(elapsed);
    if (elapsed > LONG_LATENCY_MS) {
      long++;
      refs.push(prompt.ref, ...action.refs);
    }
  }
  const state = samples.length + waits > 0 ? "observed" : "unobservable";
  return {
    result: result("prompt_action_latency", state, {
      pairs: samples.length,
      samples_ms: samples.sort((a, b) => a - b),
      long_latency: long,
      excluded_waits: waits,
      malformed,
      threshold_ms: LONG_LATENCY_MS
    }, refs, state === "observed" ? null : malformed > 0 ? "malformed_timestamps" : "no_correlated_prompt_action")
  };
}
function detectWorkflowChurn(ctx) {
  const findings = [];
  const capRefs = [
    ...ctx.groups.filter((group) => groupHas(group, ["loop_cap_hit"])).flatMap((group) => group.refs),
    ...ctx.events.filter((event) => event.value["event"] === "loop_round_end" && event.value["terminated"] === "cap_hit").map((event) => event.ref)
  ];
  const loopRows = ctx.events.filter((event) => categoryOf(event.value) === "loop");
  const entries = ctx.events.filter((event) => classOf(event) === "phase_entered" || event.value["event"] === "phase_start");
  const exits = ctx.events.filter((event) => classOf(event) === "phase_concluded" || event.value["event"] === "phase_end");
  const reentries = {};
  const reentryRefs = [];
  for (const entry of entries) {
    const phase = scalar(entry.value, "phase");
    if (exits.some((exit) => exit.line < entry.line && scalar(exit.value, "phase") === phase)) {
      reentries[phase] = (reentries[phase] ?? 0) + 1;
      reentryRefs.push(entry.ref);
    }
  }
  const repeatedLoops = Object.keys(reentries).filter((phase) => reentries[phase] >= REPEAT_THRESHOLD).sort();
  const requiredPhases = ctx.declaration ? ctx.declaration.value["required_phases"] : [];
  const entered = new Set(entries.map((entry) => scalar(entry.value, "phase")));
  const finalClose = ctx.events.filter((event) => categoryOf(event.value) === "close").sort((a, b) => b.line - a.line)[0] ?? null;
  const cursor = ctx.sidecars.find((item) => item.schema === "guild.phase_cursor.v1" && item.carrier.ref === finalClose?.ref) ?? null;
  const closed = ctx.declaration !== null && ctx.closeRefs.length > 0;
  const missing = closed ? sortedUnique(requiredPhases.filter((phase) => !entered.has(phase))) : [];
  const skipped = cursor ? missing.filter((phase) => cursor.value["bypassed_phases"].includes(phase) || !cursor.value["visited_phases"].includes(phase)) : [];
  const unconfirmed = missing.filter((phase) => !skipped.includes(phase));
  for (const phase of skipped) {
    findings.push({ kind: "workflow_churn", severity: "medium", summary: `Required phase ${phase} was never entered before the run closed.`, evidence_refs: sortedUnique([ctx.declaration.ref, ...ctx.closeRefs, cursor.ref, cursor.carrier.ref]), signature: `skipped-phase:${phase}` });
  }
  const proposals = ctx.groups.filter((group) => groupHas(group, ["recommendation_created"]));
  const repeatedProposals = /* @__PURE__ */ new Map();
  const lastProposal = /* @__PURE__ */ new Map();
  for (const group of proposals) {
    const signature = groupField(group, "signature");
    const prior = lastProposal.get(signature);
    lastProposal.set(signature, group);
    if (!prior || ctx.groups.some((candidate) => candidate.line > prior.line && candidate.line < group.line && groupHas(candidate, INPUT_CHANGE_CLASSES))) continue;
    repeatedProposals.set(signature, sortedUnique([...repeatedProposals.get(signature) ?? [], ...prior.refs, ...group.refs]));
  }
  const dimensionStates = {
    loops: loopRows.length > 0 ? "observed" : "unobservable",
    phases: entries.length > 0 && exits.length > 0 ? "observed" : "unobservable",
    skipped_phases: closed && cursor ? "observed" : "unobservable",
    proposals: proposals.length > 0 ? "observed" : "unobservable"
  };
  const observed = Object.values(dimensionStates).includes("observed");
  return {
    result: result(
      "workflow_churn",
      observed ? "observed" : "unobservable",
      {
        cap_hits: capRefs.length,
        phase_reentries: Object.fromEntries(Object.entries(reentries).sort(([a], [b]) => a.localeCompare(b))),
        repeated_phase_loops: repeatedLoops,
        skipped_required_phases: skipped,
        unconfirmed_missing_phases: unconfirmed,
        repeated_proposals: [...repeatedProposals.keys()].sort(),
        dimension_states: dimensionStates
      },
      [...capRefs, ...repeatedLoops.length > 0 ? reentryRefs : [], ...findings.flatMap((item) => item.evidence_refs), ...[...repeatedProposals.values()].flat()],
      observed ? null : "missing_phase_loop_or_proposal_evidence"
    ),
    findings
  };
}
function detectKnowledgeMemory(ctx, proofs) {
  const consumed = new Set(proofs.filter((proof) => proof.valid && proof.sidecar.value["result"] === "passed").flatMap((proof) => proof.sidecar.value["evidence_refs"]));
  const refs = [];
  const summary = (kind) => {
    const lookups2 = ctx.groups.filter((group) => groupHas(group, [`${kind}_lookup_started`, `${kind}_lookup_result`])).length;
    const outcomes = ctx.sidecars.filter((item) => item.schema === "guild.lookup_result.v1" && classOf(item.carrier) === `${kind}_lookup_result`);
    const hits = outcomes.filter((item) => item.value["outcome"] === "hit");
    const links2 = hits.filter((item) => consumed.has(String(item.value["result_ref"])));
    refs.push(...links2.flatMap((item) => [item.ref, item.carrier.ref, String(item.value["result_ref"])]));
    return { lookups: lookups2, typed_results: outcomes.length, hits: hits.length, misses: outcomes.length - hits.length, use_links: links2.length };
  };
  const knowledge = summary("knowledge");
  const memory = summary("memory");
  const links = knowledge.use_links + memory.use_links;
  const typed = knowledge.typed_results + memory.typed_results;
  const lookups = knowledge.lookups + memory.lookups;
  const state = links > 0 ? "observed" : typed > 0 ? "ambiguous" : "unobservable";
  return {
    result: result(
      "knowledge_memory",
      state,
      { knowledge, memory },
      refs,
      state === "observed" ? null : typed > 0 ? "no_result_consumption_link" : lookups > 0 ? "no_typed_lookup_outcome" : "no_lookup_evidence"
    )
  };
}
function detectToolCoverage(ctx) {
  const toolGroups = ctx.groups.filter((group) => group.rows.some((row) => categoryOf(row.value) === "tool"));
  const denials = Object.fromEntries(DENIAL_CAUSES.map((cause) => [cause, 0]));
  const outcomes = { ok: 0, failed: 0, denied: 0, started_only: 0 };
  const attempts = /* @__PURE__ */ new Map();
  for (const group of toolGroups) {
    const denial = rowsOf(group, ["tool_call_denied"])[0];
    if (denial) {
      outcomes.denied++;
      const cause = String(denial.value["signature"]).split(":", 1)[0];
      denials[cause] = (denials[cause] ?? 0) + 1;
      if (cause !== "capability_absent") continue;
    } else if (group.rows.some(isFailureRow)) outcomes.failed++;
    else if (groupHas(group, ["tool_call_finished"]) || group.rows.some((row) => row.value["event"] === "tool_call")) {
      outcomes.ok++;
      continue;
    } else {
      outcomes.started_only++;
      continue;
    }
    const key = toolActionKey(group);
    if (key !== null) attempts.set(key, [...attempts.get(key) ?? [], group]);
  }
  const evidence2 = ctx.sidecars.filter((item) => item.schema === "guild.capability_evidence.v1");
  const candidates = [];
  const supported = [];
  const findings = [];
  const supportedOnly = [];
  const owned = /* @__PURE__ */ new Set();
  for (const item of evidence2) {
    const signature = String(item.value["action_signature"]);
    const groups = attempts.get(signature) ?? [];
    if (!groups.some((group) => group.refs.includes(item.carrier.ref))) continue;
    owned.add(signature);
    const owner = item.value["owner"];
    const capability = String(item.value["capability_kind"]);
    const target = String(item.value["target"]);
    const refs = sortedUnique([...groups.flatMap((group) => group.refs), item.ref, ...item.value["evidence_refs"]]);
    if (groups.length < REPEAT_THRESHOLD) continue;
    if (capability === "plugin_invariant") {
      supportedOnly.push({ scope: "plugin", kind: "bug_report", target, severity: "high", summary: `Plugin-owned invariant ${target} failed during action ${signature}.`, evidence_refs: refs });
      continue;
    }
    const kind = owner === "project" ? PROJECT_CAPABILITY_KINDS[capability] : PLUGIN_CAPABILITY_KINDS[capability];
    candidates.push({ action_signature: signature, owner, capability_kind: capability, target, attempts: groups.length });
    const summary = `Action ${signature} failed ${groups.length} times and typed evidence names missing ${owner} capability ${target}.`;
    supported.push({ scope: owner, kind, target, severity: "medium", summary, evidence_refs: refs });
    findings.push({ kind: "tool_gap", severity: "medium", summary, evidence_refs: refs, signature: `tool-gap:${owner}:${capability}:${target}` });
  }
  const unowned = [...attempts.keys()].filter((key) => !owned.has(key)).length;
  return {
    result: result(
      "tool_coverage",
      toolGroups.length > 0 ? "observed" : "unobservable",
      {
        actions: toolGroups.length,
        outcomes,
        denials,
        gap_candidates: candidates.sort((a, b) => String(a["action_signature"]).localeCompare(String(b["action_signature"]))),
        gap_cause: candidates.length > 0 ? "observed" : "unobservable"
      },
      [...findings.flatMap((item) => item.evidence_refs), ...toolGroups.filter((group) => groupHas(group, ["tool_call_denied"])).flatMap((group) => group.refs)],
      toolGroups.length > 0 ? null : "no_tool_actions"
    ),
    findings,
    supported,
    supportedOnly,
    unowned
  };
}
function detectOutcomeQuality(ctx) {
  const records = ctx.sidecars.filter((item) => item.schema === "guild.outcome_record.v1");
  const bound = records.filter((item) => boundInput(ctx, item.value["verified_input_hash"], void 0).bound && (item.value["result"] === "passed" && item.carrier.value["status"] === "ok" || item.value["result"] === "failed" && item.carrier.value["status"] === "error"));
  const latest = (kind) => {
    const match = bound.filter((item) => item.value["kind"] === kind).sort((a, b) => b.carrier.line - a.carrier.line)[0];
    return match ? String(match.value["result"]) : "unknown";
  };
  const reopen = bound.length > 0 ? Math.max(...bound.map((item) => Number(item.value["reopen_transitions"]))) : null;
  const complete = bound.length > 0 && bound.every((item) => item.value["findings_complete"] === true);
  const residual = complete ? sortedUnique(bound.flatMap((item) => item.value["unresolved_finding_ids"])) : null;
  const state = bound.length > 0 ? "observed" : records.length > 0 ? "ambiguous" : "unobservable";
  return {
    result: result(
      "outcome_quality",
      state,
      {
        review: latest("review"),
        verify: latest("verify"),
        reopen_transitions: reopen,
        reopened: reopen === null ? null : reopen >= 1,
        residual_finding_ids: residual,
        residual_count: residual === null ? null : residual.length,
        unbound_records: records.length - bound.length
      },
      bound.flatMap((item) => [item.ref, item.carrier.ref]),
      state === "observed" ? null : state === "ambiguous" ? "unbound_verifier_input" : "no_typed_outcome_records"
    )
  };
}
function usageOutlierSingle(availability) {
  return {
    result: result("usage_outlier", "unobservable", {
      availability: Object.fromEntries(USAGE_METRICS.map((metric) => [metric, availability[metric].state]))
    }, [], "requires_comparison_cohort")
  };
}
function usageAvailability(events, groups, eligible) {
  const semanticSpans = new Set(events.filter(({ value }) => value["schema_version"] === "guild.trace.analysis.v2").map(({ value }) => scalar(value, "span_id")).filter((value) => value !== null));
  const counted = new Set(events.filter(({ value }) => {
    const span = scalar(value, "span_id");
    return value["schema_version"] === "guild.trace.analysis.v2" || !span || !semanticSpans.has(span);
  }).map((event) => event.ref));
  const explicit = (event, metric) => {
    const tokens = asRecord(event.value["tokens"]);
    const has = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
    if (metric === "input") return has(tokens["input"]) || has(event.value["tokens_in"]);
    if (metric === "output") return has(tokens["output"]) || has(event.value["tokens_out"]);
    if (metric === "duration_ms") return has(event.value["duration_ms"]) || has(event.value["latency_ms"]);
    return has(tokens[metric]);
  };
  const tokenBoundary = (group) => groupHas(group, ["agent_response_received"]) || group.rows.some((row) => row.value["tokens"] !== void 0 || row.value["tokens_in"] !== void 0 || row.value["tokens_out"] !== void 0);
  const durationBoundary = (group) => groupHas(group, ["tool_call_finished", "tool_call_failed"]) || group.rows.some((row) => row.value["event"] === "tool_call" || row.value["event"] === "phase_end");
  return Object.fromEntries(USAGE_METRICS.map((metric) => {
    const refs = sortedUnique(events.filter((event) => counted.has(event.ref) && explicit(event, metric)).map((event) => event.ref));
    const boundaries = groups.filter(metric === "duration_ms" ? durationBoundary : tokenBoundary);
    const covered = boundaries.length > 0 && boundaries.every((group) => group.rows.some((row) => counted.has(row.ref) && explicit(row, metric)));
    const state = refs.length === 0 ? "unobserved" : eligible && covered ? "complete" : "partial";
    return [metric, { state, evidence_refs: refs, missing_reason: state === "complete" ? null : "incomplete_observation" }];
  }));
}
function knownIdentity(values) {
  const known = sortedUnique(values.filter((value) => value !== null && value !== "unknown"));
  return known.length === 1 && values.every((value) => value === null || value === known[0]) ? known[0] : null;
}
function analysisCohort(manifest, provenanceRaw, configSnapshot, events) {
  let provenance = {};
  try {
    provenance = asRecord(JSON.parse(provenanceRaw));
  } catch {
  }
  const inspections = events.filter(({ value }) => value["schema_version"] === "guild.trace.model_inspection.v1" && value["identity_trust"] === "verified").map(({ value }) => scalar(value, "actual_model"));
  const modelSources = [scalar(provenance, "model"), ...inspections].filter((value) => value !== null);
  return {
    run_class: scalar(manifest, "run_class"),
    model: modelSources.length > 0 ? knownIdentity(modelSources) : null,
    provider: knownIdentity([scalar(provenance, "provider")]),
    config_hash: configSnapshot ? `sha256:${sha2564(canonicalJson3({ effective: configSnapshot["effective"], plugin: configSnapshot["plugin"] }))}` : null
  };
}
function inputManifestHash(entries) {
  return `sha256:${sha2564(canonicalJson3(entries))}`;
}
var RUNAWAY_MAX_UNIT = 60;
var RUNAWAY_MIN_REPEATS = 10;
var RUNAWAY_MIN_SPAN = 200;
function runawayRepetitionUnit(text) {
  const cp = Array.from(text);
  for (let period = 1; period <= RUNAWAY_MAX_UNIT; period++) {
    let runStart = 0;
    for (let i = 0; i + period <= cp.length; i++) {
      if (i + period < cp.length && cp[i] === cp[i + period]) continue;
      const span = i + period - runStart;
      if (span >= RUNAWAY_MIN_SPAN && span >= period * RUNAWAY_MIN_REPEATS) {
        const unit = cp.slice(runStart, runStart + period).join("");
        if (/[\p{L}\p{N}]/u.test(unit)) return unit;
      }
      runStart = i + 1;
    }
  }
  return null;
}
function detectFindings(analysisId, events, groups) {
  const findings = [];
  const failures = /* @__PURE__ */ new Map();
  const steering = [];
  for (const group of groups) {
    if (group.rows.some(isFailureRow)) {
      const signature = failureSignature(group);
      if (signature !== null) failures.set(signature, [...failures.get(signature) ?? [], group]);
    }
    for (const row of rowsOf(group, ["instruction_violation_detected"]).slice(0, 1)) {
      findings.push(finding(analysisId, "instruction_violation", "high", "The trace records an instruction violation.", group.refs, scalar(row.value, "signature") ?? "instruction-violation"));
    }
    for (const row of rowsOf(group, ["loop_cap_hit"]).slice(0, 1)) {
      findings.push(finding(analysisId, "workflow_churn", "medium", "A workflow loop reached its cap.", group.refs, scalar(row.value, "signature") ?? "loop-cap"));
    }
    if (groupHas(group, ["user_steering_received"])) steering.push(group);
  }
  for (const event of events) {
    const excerpt = event.value["event"] === "tool_call" && event.value["tool"] === "Agent" ? event.value["result_excerpt_redacted"] : null;
    const unit = typeof excerpt === "string" ? runawayRepetitionUnit(excerpt) : null;
    if (unit === null) continue;
    findings.push(finding(
      analysisId,
      "runaway_repetition",
      "high",
      "An agent output repeated the same text back to back (decoder loop).",
      [event.ref],
      `runaway_repetition:Agent:${sha2564(unit).slice(0, 12)}`
    ));
  }
  for (const [signature, attempts] of [...failures.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (attempts.length >= REPEAT_THRESHOLD) {
      findings.push(finding(analysisId, "repeated_failure", "high", `The same failed action recurred ${attempts.length} times.`, attempts.flatMap((group) => group.refs), signature));
    }
  }
  if (steering.length >= REPEAT_THRESHOLD) {
    findings.push(finding(
      analysisId,
      "prompt_inefficiency",
      "medium",
      `The run required ${steering.length} user steering interventions.`,
      steering.flatMap((group) => group.refs),
      "repeated-user-steering"
    ));
  }
  return findings.sort((a, b) => a.id.localeCompare(b.id));
}

// src/domains/telemetry/analysis/run-analysis.ts
function recommendationRoutingFields(scope) {
  const routing = routingForScope(scope);
  return {
    suggested_owner: scope === "plugin" ? "guild-plugin" : "project",
    next_action: routing.action,
    requires_user_approval: true,
    routing
  };
}
function recommendationsFor(analysisId, runId, findings, supported = []) {
  const v1 = findings.filter((item) => item.kind !== "tool_gap").map((item) => {
    const scope = item.kind === "telemetry_gap" ? "plugin" : "project";
    const kind = item.kind === "repeated_failure" ? "clarify_prompt_contract" : item.kind === "telemetry_gap" ? "telemetry_gap" : "update_workflow";
    return { scope, kind, severity: item.severity, summary: item.summary, evidence_refs: item.evidence_refs };
  });
  const seen = /* @__PURE__ */ new Set();
  return [...v1, ...supported].map((item) => {
    const refs = sortedUnique(item.evidence_refs);
    const signature = evidenceSignature(item.scope, item.kind, refs);
    return {
      schema_version: "guild.recommendation.v1",
      id: stableId("rec", signature),
      source_id: runId,
      source_analysis_id: analysisId,
      scope: item.scope,
      kind: item.kind,
      confidence: refs.length >= 2 ? "high" : "medium",
      severity: item.severity,
      evidence_refs: refs,
      evidence_signature: signature,
      affected_runs: [runId],
      proposed_action: item.summary,
      status: "proposed",
      ...recommendationRoutingFields(item.scope)
    };
  }).filter((item) => !seen.has(item.evidence_signature) && seen.add(item.evidence_signature) !== void 0).sort((a, b) => a.id.localeCompare(b.id));
}
function assessment(observableRefs, violatedRefs = []) {
  if (observableRefs.length === 0) return { status: "unobservable", evidence_refs: [] };
  if (violatedRefs.length > 0) return { status: "violated", evidence_refs: [.../* @__PURE__ */ new Set([...observableRefs, ...violatedRefs])].sort() };
  return { status: "ambiguous", evidence_refs: observableRefs.slice().sort() };
}
function collectRunInputs(root, runId) {
  const dir = runDir(root, runId);
  const runFile = resolveRunInputFile(dir, "run.yaml");
  const runRaw = runFile ? readText(runFile) : null;
  if (runRaw === null) throw new Error(`run ${runId} has no run.yaml`);
  const manifest = asRecord(parseYaml(runRaw));
  const { events, raw: eventsRaw, parseErrors, invalidRecords } = loadEvents(root, runId);
  const configRef = scalar(manifest, "config_snapshot_ref");
  const configPath = configRef ? resolveRunInputFile(dir, configRef) : null;
  const provenancePath = resolveRunInputFile(dir, "provenance.json");
  const provenanceRaw = provenancePath ? readText(provenancePath) ?? "" : "";
  const lifetimeRaw = ["run-meta.json", "disposition.json"].map((name) => {
    const file = resolveRunInputFile(dir, name);
    const raw = file ? readText(file) : null;
    return raw === null ? "" : `
${name}
${raw}`;
  }).join("");
  const sourceHash = sha2564(runRaw + "\n" + provenanceRaw + "\n" + (configPath ? readText(configPath) ?? "" : "") + "\n" + eventsRaw + lifetimeRaw);
  const store = /* @__PURE__ */ new Map();
  const sidecars = readSidecars(store, dir, runId, events);
  const declarations = sidecars.filter((item) => item.schema === "guild.analysis_declaration.v1");
  let declaration = null;
  let declarationReason = null;
  if (new Set(declarations.map((item) => canonicalJson3(item.value))).size > 1) declarationReason = "conflicting_instruction_declarations";
  else if (declarations.length > 0) {
    const assessed = readAdditiveInput(store, dir, runId, declarations[0].value["assessed_input_ref"]);
    if (assessed.bytes !== null && assessed.entry.sha256 === declarations[0].value["assessed_input_hash"]) declaration = declarations[0];
    else declarationReason = "assessed_input_unbound";
  }
  return {
    dir,
    manifest,
    provenanceRaw,
    configRef,
    configSnapshot: readConfigSnapshot(configPath, runId),
    events,
    parseErrors,
    invalidRecords,
    sourceHash,
    store,
    sidecars,
    declaration,
    declarationReason
  };
}
function manifestEntries(store) {
  return [...store.values()].map(({ entry }) => ({ ref: entry.ref, sha256: entry.sha256, status: entry.status })).sort((a, b) => a.ref.localeCompare(b.ref));
}
function analyzeRun(root, runId) {
  const inputs = collectRunInputs(root, runId);
  const { manifest, events, parseErrors, invalidRecords, sourceHash, configRef } = inputs;
  const scope = scalar(manifest, "run_scope");
  const initiativeId = scalar(manifest, "initiative_attachment");
  const independentGroup = scalar(manifest, "independent_run_group");
  const runScope = scope === "initiative" || scope === "independent" ? scope : initiativeId !== null ? "initiative" : "unknown";
  const configExists = inputs.configSnapshot !== null;
  const identityComplete = runScope !== "unknown" && (runScope === "initiative" ? initiativeId !== null : independentGroup !== null);
  const categories = new Set(events.map((event) => categoryOf(event.value)).filter((value) => value !== null));
  const missing = REQUIRED_COVERAGE.filter((category) => !categories.has(category));
  if (!identityComplete) missing.unshift("run identity");
  if (!configExists) missing.unshift("plugin-config-snapshot.json");
  if (parseErrors > 0) missing.push("trace parseability");
  if (invalidRecords > 0) missing.push("trace validity");
  const present = [
    ...identityComplete ? ["run identity"] : [],
    ...configExists ? ["plugin-config-snapshot.json"] : [],
    ...parseErrors === 0 ? ["trace parseability"] : [],
    ...invalidRecords === 0 ? ["trace validity"] : [],
    ...REQUIRED_COVERAGE.filter((category) => categories.has(category))
  ];
  const denominator = COMPLETENESS_REQUIREMENTS.length;
  const score = Math.round(present.length / denominator * 100);
  const analysisId = `analysis:${runId}:${sourceHash.slice(0, 12)}`;
  const groups = actionGroups(events, runId);
  const findings = detectFindings(analysisId, events, groups);
  if (missing.length > 0) {
    findings.push(finding(
      analysisId,
      "telemetry_gap",
      "medium",
      `Analysis evidence is incomplete: ${[...new Set(missing)].sort().join(", ")}.`,
      [`${GUILD_DIR_NAME}/runs/${runId}/run.yaml`],
      `missing:${[...new Set(missing)].sort().join("|")}`
    ));
  }
  const instructionRefs = [...evidenceFor(events, "prompt"), ...evidenceFor(events, "gate")];
  const violationRefs = findings.filter((item) => item.kind === "instruction_violation").flatMap((item) => item.evidence_refs);
  const promptRefs = evidenceFor(events, "prompt");
  const workflowRefs = [...evidenceFor(events, "phase"), ...evidenceFor(events, "loop"), ...evidenceFor(events, "gate")];
  const toolRefs = evidenceFor(events, "tool");
  const isLightweight = manifest["run_class"] === "lightweight";
  const eligible = isLightweight || identityComplete && configExists && parseErrors === 0 && invalidRecords === 0 && REQUIRED_COVERAGE.every((category) => categories.has(category));
  const ctx = {
    runId,
    events,
    groups,
    sidecars: inputs.sidecars,
    declaration: inputs.declaration,
    declarationReason: inputs.declarationReason,
    store: inputs.store,
    dir: inputs.dir,
    eligible,
    closeRefs: events.filter((event) => categoryOf(event.value) === "close").map((event) => event.ref),
    instructionObservableRefs: instructionRefs,
    v1ViolationRefs: violationRefs
  };
  const usage2 = tokenUsage(events);
  const availability = usageAvailability(events, groups, eligible);
  const instruction = detectInstructionFollowing(ctx);
  const proofs = instructionProofs(ctx);
  const tools = detectToolCoverage(ctx);
  const outputs = [
    instruction,
    detectRepeatedMistake(ctx, proofs),
    detectSteering(ctx),
    detectClarification(ctx),
    detectRedundantPrompt(ctx),
    usageOutlierSingle(availability),
    detectPromptActionLatency(ctx),
    detectWorkflowChurn(ctx),
    detectKnowledgeMemory(ctx, proofs),
    tools,
    detectOutcomeQuality(ctx)
  ];
  const supported = [...tools.supported ?? [], ...tools.supportedOnly];
  const unownedFailures = groups.filter((group) => group.rows.some(isFailureRow)).length - new Set(supported.flatMap((item) => groups.filter((group) => group.rows.some(isFailureRow) && group.refs.some((ref) => item.evidence_refs.includes(ref))))).size;
  const scopeState = supported.length > 0 ? "observed" : unownedFailures > 0 ? "ambiguous" : "unobservable";
  outputs.push({
    result: result(
      "recommendation_scope",
      scopeState,
      {
        supported: supported.map((item) => ({ scope: item.scope, kind: item.kind, target: item.target })).sort((a, b) => `${a.scope}|${a.kind}|${a.target}`.localeCompare(`${b.scope}|${b.kind}|${b.target}`)),
        unowned_failed_actions: unownedFailures
      },
      supported.flatMap((item) => item.evidence_refs),
      scopeState === "observed" ? null : scopeState === "ambiguous" ? "unowned_action_failure" : "no_ownership_evidence"
    )
  });
  if (eligible) {
    for (const extra of outputs.flatMap((output) => output.findings ?? [])) {
      findings.push(finding(analysisId, extra.kind, extra.severity, extra.summary, extra.evidence_refs, extra.signature));
    }
  }
  const uniqueFindings = [...new Map(findings.map((item) => [item.id, item])).values()].sort((a, b) => a.id.localeCompare(b.id));
  const inputManifest = manifestEntries(inputs.store);
  const instructionAssessment = !eligible ? { status: "unobservable", evidence_refs: [] } : instruction.aggregate === "satisfied" ? { status: "satisfied", evidence_refs: sortedUnique([...instructionRefs, ...instruction.satisfiedRefs]) } : assessment(instructionRefs, [...violationRefs, ...instruction.typedViolationRefs]);
  return {
    schema_version: "guild.run_analysis.v1",
    analysis_id: analysisId,
    run_id: runId,
    source_hash: sourceHash,
    eligible,
    identity: {
      run_scope: runScope,
      initiative_id: initiativeId,
      independent_group_id: independentGroup,
      config_snapshot_ref: configRef,
      host: scalar(asRecord(manifest["host"]), "resolved") ?? "unknown",
      phase: scalar(manifest, "phase")
    },
    completeness: { score, present: present.sort(), missing: [...new Set(missing)] },
    assessments: {
      instruction_following: instructionAssessment,
      prompt_efficiency: eligible ? assessment(promptRefs) : { status: "unobservable", evidence_refs: [] },
      workflow: eligible ? assessment(workflowRefs) : { status: "unobservable", evidence_refs: [] },
      tool_coverage: eligible ? assessment(toolRefs) : { status: "unobservable", evidence_refs: [] }
    },
    usage: { ...usage2, availability },
    findings: uniqueFindings,
    recommendations: recommendationsFor(analysisId, runId, uniqueFindings, eligible ? supported : []),
    diagnostics: {
      contract: DIAGNOSTICS_CONTRACT,
      input_manifest: inputManifest,
      input_hash: inputManifestHash(inputManifest),
      cohort: analysisCohort(manifest, inputs.provenanceRaw, inputs.configSnapshot, events),
      results: outputs.map((output) => output.result).sort((a, b) => a.detector.localeCompare(b.detector)),
      instruction_checks: instruction.checks
    }
  };
}
function cachedCoreWellFormed(cached) {
  const strings2 = (value) => arrayOf(value, (item) => typeof item === "string");
  const count = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
  const assessments = asRecord(cached["assessments"]);
  const completeness = asRecord(cached["completeness"]);
  const usage2 = asRecord(cached["usage"]);
  const tokens = asRecord(usage2["tokens"]);
  const availability = asRecord(usage2["availability"]);
  const identity = asRecord(cached["identity"]);
  const nullableString = (value) => value === null || nonEmptyString(value);
  return typeof cached["eligible"] === "boolean" && hasOnlyKeys(identity, /* @__PURE__ */ new Set(["run_scope", "initiative_id", "independent_group_id", "config_snapshot_ref", "host", "phase"])) && typeof identity["run_scope"] === "string" && ["initiative", "independent", "unknown"].includes(identity["run_scope"]) && nullableString(identity["initiative_id"]) && nullableString(identity["independent_group_id"]) && nullableString(identity["config_snapshot_ref"]) && nonEmptyString(identity["host"]) && nullableString(identity["phase"]) && arrayOf(cached["findings"], (item) => {
    const finding2 = item !== null && typeof item === "object" && !Array.isArray(item) ? item : null;
    return finding2 !== null && hasOnlyKeys(finding2, /* @__PURE__ */ new Set(["id", "kind", "severity", "summary", "evidence_refs", "signature"])) && nonEmptyString(finding2["id"]) && typeof finding2["kind"] === "string" && FINDING_KINDS.has(finding2["kind"]) && typeof finding2["severity"] === "string" && SEVERITY_VALUES.has(finding2["severity"]) && typeof finding2["summary"] === "string" && stringArray(finding2["evidence_refs"]) && nonEmptyString(finding2["signature"]);
  }) && hasOnlyKeys(assessments, /* @__PURE__ */ new Set(["instruction_following", "prompt_efficiency", "workflow", "tool_coverage"])) && ["instruction_following", "prompt_efficiency", "workflow", "tool_coverage"].every((key) => {
    const item = asRecord(assessments[key]);
    return typeof item["status"] === "string" && ["satisfied", "violated", "ambiguous", "unobservable"].includes(item["status"]) && strings2(item["evidence_refs"]);
  }) && typeof completeness["score"] === "number" && completeness["score"] >= 0 && completeness["score"] <= 100 && strings2(completeness["present"]) && strings2(completeness["missing"]) && count(usage2["llm_event_count"]) && strings2(usage2["specialists_dispatched"]) && count(usage2["duration_ms"]) && ["input", "output", "cached", "total", "cost_usd"].every((key) => count(tokens[key])) && USAGE_METRICS.every((metric) => {
    const item = asRecord(availability[metric]);
    return typeof item["state"] === "string" && ["complete", "partial", "unobserved"].includes(item["state"]) && strings2(item["evidence_refs"]);
  });
}
function loadOrAnalyzeRun(root, runId, opts = {}) {
  const out = loadOrAnalyzeRunCore(root, runId);
  return opts.runState === void 0 ? out : { ...out, run_state: opts.runState(root, runId) };
}
function loadOrAnalyzeRunCore(root, runId) {
  assertSafeId(runId, "run id");
  const inputs = collectRunInputs(root, runId);
  const currentInputHash = inputManifestHash(manifestEntries(inputs.store));
  const file = path23.join(durableGuildDir(root), "analysis", "runs", runId, "analysis.json");
  const raw = readExistingContainedText(root, file);
  const recompute = (reason) => ({ analysis: analyzeRun(root, runId), cache: "recomputed", reason });
  if (raw === null) return recompute("missing");
  let cached;
  try {
    cached = asRecord(JSON.parse(raw));
  } catch {
    return recompute("malformed");
  }
  if (cached["schema_version"] !== "guild.run_analysis.v1" || cached["run_id"] !== runId || typeof cached["source_hash"] !== "string" || cached["analysis_id"] !== `analysis:${runId}:${String(cached["source_hash"]).slice(0, 12)}` || !Array.isArray(cached["recommendations"])) return recompute("malformed");
  try {
    cached["recommendations"].forEach((item, index) => assertRecommendation(item, `cached recommendation ${index + 1}`));
  } catch {
    return recompute("malformed");
  }
  const diagnostics = asRecord(cached["diagnostics"]);
  if (diagnostics["contract"] !== DIAGNOSTICS_CONTRACT || !Array.isArray(diagnostics["input_manifest"]) || !Array.isArray(diagnostics["results"])) {
    return recompute(cached["diagnostics"] === void 0 ? "legacy_diagnostics" : "malformed");
  }
  if (!cachedCoreWellFormed(cached)) return recompute("malformed");
  if (diagnostics["input_hash"] !== inputManifestHash(diagnostics["input_manifest"])) return recompute("malformed");
  if (cached["source_hash"] !== inputs.sourceHash) return recompute("stale_source");
  if (diagnostics["input_hash"] !== currentInputHash) return recompute("stale_inputs");
  return { analysis: cached, cache: "hit", reason: null };
}
var INPUT_HASH_FORMAT = /^sha256:[a-f0-9]{64}$/;
var SOURCE_HASH_FORMAT = /^[a-f0-9]{64}$/;
var ANALYSIS_ID_FORMAT = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,255}$/;
var InspectionRefusal = class extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
  reason;
};
function inspectionRefusal(reason) {
  throw new InspectionRefusal(reason);
}
function currentRunHashes(root, runId) {
  const located = locateRunDir(path23.resolve(root), runId);
  const runs = path23.join(durableGuildDir(path23.resolve(root)), "runs");
  try {
    fs20.lstatSync(located?.dir ?? path23.join(runs, runId));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    inspectionRefusal("unsafe_source_inputs");
  }
  let inputs;
  try {
    inputs = collectRunInputs(root, runId);
  } catch (error) {
    if (error instanceof Error && /has no run\.yaml/.test(error.message)) return null;
    inspectionRefusal("unsafe_source_inputs");
  }
  for (const proof of inputs.sidecars) {
    if (inputs.declaration && proof.schema === "guild.instruction_evidence.v1" && proof.value["verification_input_ref"] !== void 0 && proof.value["verified_input_hash"] === inputs.declaration.value["assessed_input_hash"]) {
      try {
        readAdditiveInput(inputs.store, inputs.dir, runId, proof.value["verification_input_ref"]);
      } catch {
        inspectionRefusal("unsafe_source_inputs");
      }
    }
  }
  return { sourceHash: inputs.sourceHash, inputHash: inputManifestHash(manifestEntries(inputs.store)) };
}
function readArtifactNoFollow(root, relative10) {
  let file;
  try {
    file = resolveRunInputFile(path23.resolve(root), relative10);
  } catch {
    inspectionRefusal("unsafe_artifact_path");
  }
  if (file === null) return null;
  try {
    return fs20.readFileSync(file, "utf8");
  } catch {
    inspectionRefusal("artifact_unreadable");
  }
}
var DETECTOR_STATES = /* @__PURE__ */ new Set(["observed", "ambiguous", "unobservable"]);
var plainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function detectorResultsWellFormed(value, dimension) {
  const keys = /* @__PURE__ */ new Set(["detector", "state", "value", "evidence_refs", "reason", ...dimension ? ["by_run", "comparable_runs"] : []]);
  if (!Array.isArray(value) || value.length !== DETECTOR_IDS.length) return false;
  const seen = /* @__PURE__ */ new Set();
  return value.every((item) => {
    if (!plainObject(item) || !hasOnlyKeys(item, keys) || typeof item["detector"] !== "string" || !DETECTOR_IDS.includes(item["detector"]) || seen.has(item["detector"]) || typeof item["state"] !== "string" || !DETECTOR_STATES.has(item["state"]) || !plainObject(item["value"]) || !stringArray(item["evidence_refs"]) || !(item["reason"] === null || typeof item["reason"] === "string")) return false;
    seen.add(item["detector"]);
    if (!dimension) return true;
    const byRun = item["by_run"];
    return plainObject(byRun) && Object.keys(byRun).length === dimension.runIds.length && dimension.runIds.every((id2) => {
      const entry = byRun[id2];
      return plainObject(entry) && hasOnlyKeys(entry, /* @__PURE__ */ new Set(["state", "eligible", "value"])) && typeof entry["state"] === "string" && (DETECTOR_STATES.has(entry["state"]) || entry["state"] === "legacy_unknown") && typeof entry["eligible"] === "boolean" && plainObject(entry["value"]);
    }) && arrayOf(item["comparable_runs"], (id2) => typeof id2 === "string" && dimension.runIds.includes(id2));
  });
}
function inspectRunArtifact(root, runId, base, raw) {
  let cached;
  try {
    cached = asRecord(JSON.parse(raw));
  } catch {
    inspectionRefusal("malformed_artifact");
  }
  const schema = cached["schema_version"];
  if (schema !== "guild.run_analysis.v1") return { ...base, state: "unsupported", schema_version: typeof schema === "string" ? schema : null, reason: "unknown_core_schema" };
  const sourceHash = cached["source_hash"];
  if (cached["run_id"] !== runId || typeof sourceHash !== "string" || !SOURCE_HASH_FORMAT.test(sourceHash) || cached["analysis_id"] !== `analysis:${runId}:${sourceHash.slice(0, 12)}` || !Array.isArray(cached["recommendations"])) {
    inspectionRefusal("malformed_artifact");
  }
  try {
    cached["recommendations"].forEach((item, index) => assertRecommendation(item, `recommendation ${index + 1}`));
  } catch {
    inspectionRefusal("malformed_artifact");
  }
  const current = currentRunHashes(root, runId);
  const recorded = {
    ...base,
    schema_version: schema,
    source_analysis_id: cached["analysis_id"],
    source_hash: sourceHash,
    current_source_hash: current?.sourceHash ?? null,
    current_input_hash: current?.inputHash ?? null
  };
  const diagnostics = cached["diagnostics"];
  if (diagnostics === void 0) return { ...recorded, state: "unsupported", reason: "legacy_diagnostics_missing" };
  const contract = asRecord(diagnostics)["contract"];
  if (contract !== DIAGNOSTICS_CONTRACT) {
    const claimed = asRecord(diagnostics)["input_hash"];
    return { ...recorded, input_hash: typeof claimed === "string" && INPUT_HASH_FORMAT.test(claimed) ? claimed : null, state: "unsupported", reason: "unknown_diagnostics_contract" };
  }
  const record = asRecord(diagnostics);
  const manifest = record["input_manifest"];
  const inputHash = record["input_hash"];
  if (!Array.isArray(manifest) || !detectorResultsWellFormed(record["results"]) || typeof inputHash !== "string" || !INPUT_HASH_FORMAT.test(inputHash) || inputHash !== inputManifestHash(manifest) || !cachedCoreWellFormed(cached)) {
    inspectionRefusal("malformed_artifact");
  }
  const withInput = { ...recorded, input_hash: inputHash };
  if (current === null) return { ...withInput, state: "stale", reason: "source_inputs_missing" };
  if (current.sourceHash !== sourceHash) return { ...withInput, state: "stale", reason: "stale_source" };
  if (current.inputHash !== inputHash) return { ...withInput, state: "stale", reason: "stale_inputs" };
  return { ...withInput, state: "current", eligible: true, reason: null };
}
function comparisonRunsHash(runs) {
  return `sha256:${sha2564(canonicalJson3(runs.map(({ run_id, source_hash, input_hash }) => ({ run_id, source_hash, input_hash }))))}`;
}
function inspectComparisonArtifact(root, comparisonId, base, raw) {
  let cached;
  try {
    cached = asRecord(JSON.parse(raw));
  } catch {
    inspectionRefusal("malformed_artifact");
  }
  const schema = cached["schema_version"];
  if (schema !== "guild.run_comparison.v1") return { ...base, state: "unsupported", schema_version: typeof schema === "string" ? schema : null, reason: "unknown_core_schema" };
  const runIds = cached["run_ids"];
  const sourceHashes = cached["source_hashes"];
  if (cached["comparison_id"] !== comparisonId || !arrayOf(runIds, (id2) => typeof id2 === "string" && SAFE_ID.test(id2)) || !arrayOf(sourceHashes, (hash2) => typeof hash2 === "string" && SOURCE_HASH_FORMAT.test(hash2)) || runIds.length < 2 || runIds.length !== sourceHashes.length || runIds.some((id2, index, all) => index > 0 && all[index - 1].localeCompare(id2) >= 0) || !Array.isArray(cached["recommendations"])) {
    inspectionRefusal("malformed_artifact");
  }
  const ids = runIds;
  const hashes = sourceHashes;
  const material = ids.map((id2, index) => `${id2}:${hashes[index]}`).join("|");
  if (stableId("comparison", material) !== comparisonId) inspectionRefusal("malformed_artifact");
  try {
    cached["recommendations"].forEach((item, index) => assertRecommendation(item, `recommendation ${index + 1}`));
  } catch {
    inspectionRefusal("malformed_artifact");
  }
  const current = ids.map((id2) => currentRunHashes(root, id2));
  const currentMaterial = current.every((item) => item !== null) ? ids.map((id2, index) => `${id2}:${current[index].sourceHash}`).join("|") : null;
  const recorded = {
    ...base,
    schema_version: schema,
    source_analysis_id: comparisonId,
    source_hash: sha2564(material),
    current_source_hash: currentMaterial === null ? null : sha2564(currentMaterial),
    current_input_hash: currentMaterial === null ? null : comparisonRunsHash(ids.map((id2, index) => ({ run_id: id2, source_hash: current[index].sourceHash, input_hash: current[index].inputHash })))
  };
  const diagnostics = cached["diagnostics"];
  if (diagnostics === void 0) return { ...recorded, state: "unsupported", reason: "legacy_diagnostics_missing" };
  const record = asRecord(diagnostics);
  if (record["contract"] !== DIAGNOSTICS_CONTRACT) return { ...recorded, state: "unsupported", reason: "unknown_diagnostics_contract" };
  const retained = record["runs"];
  if (!Array.isArray(retained) || retained.length !== ids.length || !retained.every((value, index) => {
    if (!plainObject(value) || !hasOnlyKeys(value, /* @__PURE__ */ new Set(["run_id", "source_hash", "input_hash", "eligible"]))) return false;
    return value["run_id"] === ids[index] && value["source_hash"] === hashes[index] && typeof value["eligible"] === "boolean" && (value["input_hash"] === null || typeof value["input_hash"] === "string" && INPUT_HASH_FORMAT.test(value["input_hash"]));
  }) || !detectorResultsWellFormed(record["dimensions"], { runIds: ids })) inspectionRefusal("malformed_artifact");
  const retainedRuns = retained;
  const withInput = { ...recorded, input_hash: comparisonRunsHash(retainedRuns) };
  if (retainedRuns.some((item) => item.input_hash === null)) return { ...withInput, state: "unsupported", reason: "retained_run_legacy_diagnostics" };
  if (currentMaterial === null) return { ...withInput, state: "stale", reason: "retained_run_missing" };
  if (withInput.current_source_hash !== withInput.source_hash) return { ...withInput, state: "stale", reason: "stale_source" };
  if (withInput.current_input_hash !== withInput.input_hash) return { ...withInput, state: "stale", reason: "stale_inputs" };
  return { ...withInput, state: "current", eligible: true, reason: null };
}
function inspectAnalysisArtifact(root, kind, sourceId) {
  const base = {
    ok: true,
    state: "missing",
    kind,
    source_id: sourceId,
    artifact_ref: null,
    schema_version: null,
    source_analysis_id: null,
    source_hash: null,
    current_source_hash: null,
    input_hash: null,
    current_input_hash: null,
    eligible: false,
    reason: null
  };
  try {
    if (kind !== "run" && kind !== "comparison") inspectionRefusal("unknown_artifact_kind");
    try {
      assertRecommendationSourceId(sourceId, "source id");
    } catch {
      inspectionRefusal("unsafe_source_id");
    }
    const artifactRef = kind === "run" ? `${GUILD_DIR_NAME}/analysis/runs/${sourceId}/analysis.json` : `${GUILD_DIR_NAME}/analysis/comparisons/${sourceId}/comparison.json`;
    const located = { ...base, artifact_ref: artifactRef };
    const raw = readArtifactNoFollow(root, artifactRef);
    if (raw === null) {
      if (kind === "run") {
        const current = currentRunHashes(root, sourceId);
        return { ...located, current_source_hash: current?.sourceHash ?? null, current_input_hash: current?.inputHash ?? null, reason: "artifact_missing" };
      }
      return { ...located, reason: "artifact_missing" };
    }
    return kind === "run" ? inspectRunArtifact(root, sourceId, located, raw) : inspectComparisonArtifact(root, sourceId, located, raw);
  } catch (error) {
    if (!(error instanceof InspectionRefusal)) throw error;
    return { ...base, ok: false, state: "refused", eligible: false, reason: error.reason };
  }
}
function assertExpectedContextShape(expected) {
  if (expected === void 0) return;
  if (typeof expected.analysisId !== "string" || !ANALYSIS_ID_FORMAT.test(expected.analysisId)) {
    throw new Error("expected-analysis-id must be a producer-issued analysis identity");
  }
  if (typeof expected.inputHash !== "string" || !INPUT_HASH_FORMAT.test(expected.inputHash)) {
    throw new Error("expected-input-hash must be sha256:<64 lowercase hex>");
  }
}
function assertDecisionContext(root, sourceId, expected) {
  const runArtifact = path23.join(durableGuildDir(root), "analysis", "runs", sourceId, "analysis.json");
  const kind = fs20.existsSync(runArtifact) ? "run" : "comparison";
  const inspection = inspectAnalysisArtifact(root, kind, sourceId);
  if (expected !== void 0) {
    const changed = inspection.state !== "current" ? `${inspection.state}:${inspection.reason}` : inspection.source_analysis_id !== expected.analysisId ? "analysis_identity_changed" : inspection.input_hash !== expected.inputHash || inspection.current_input_hash !== expected.inputHash ? "input_hash_changed" : null;
    if (changed !== null) throw new Error(`expected_context_changed: ${changed}`);
    return;
  }
  if (inspection.state === "missing") return;
  if (inspection.state === "refused") throw new Error(`recommendation source refused: ${inspection.reason}`);
  if (inspection.state === "stale" || inspection.state === "unsupported" && inspection.source_hash !== null && inspection.current_source_hash !== inspection.source_hash) {
    throw new Error(`source_context_stale: ${inspection.reason === "legacy_diagnostics_missing" ? "stale_source" : inspection.reason}`);
  }
  if (inspection.state === "unsupported" && inspection.reason === "unknown_diagnostics_contract" && (inspection.input_hash === null || inspection.input_hash !== inspection.current_input_hash)) {
    throw new Error("source_context_stale: stale_inputs");
  }
}
function renderAnalysis(analysis) {
  const missing = analysis.completeness.missing.length > 0 ? analysis.completeness.missing.map((item) => `- ${item}`).join("\n") : "- none";
  const findings = analysis.findings.length > 0 ? analysis.findings.map((item) => `- **${item.kind}** \u2014 ${item.summary} (${item.evidence_refs.join(", ")})`).join("\n") : "- none";
  return `# Run analysis: ${analysis.run_id}

Schema: \`${analysis.schema_version}\`  
Eligible: **${analysis.eligible}**  
Evidence completeness: **${analysis.completeness.score}%**

## Missing evidence

${missing}

## Findings

${findings}
`;
}
function writeRunAnalysis(root, analysis) {
  return withRecommendationLock(root, () => {
    assertRecommendationSourceId(analysis.run_id, "run id");
    const outDir = path23.join(durableGuildDir(root), "analysis", "runs", analysis.run_id);
    const recommendationsDir = path23.join(durableGuildDir(root), "recommendations");
    const json = path23.join(outDir, "analysis.json");
    const markdown = path23.join(outDir, "analysis.md");
    const recommendations = path23.join(recommendationsDir, `${analysis.run_id}.jsonl`);
    assertGeneratedRecommendations(root, analysis.recommendations, {
      sourceId: analysis.run_id,
      sourceAnalysisId: analysis.analysis_id,
      runIds: [analysis.run_id]
    });
    const queue = path23.join(recommendationsDir, "queue.jsonl");
    const activity = path23.join(recommendationsDir, "activity.jsonl");
    return withFileTransaction(root, [json, markdown, recommendations, queue, activity], () => {
      const preserved = preserveRecordedStatuses(root, recommendations, analysis.recommendations, analysis.analysis_id);
      const recordedAnalysis = { ...analysis, recommendations: preserved.records };
      atomicWrite2(root, json, JSON.stringify(recordedAnalysis, null, 2) + "\n");
      atomicWrite2(root, markdown, renderAnalysis(recordedAnalysis));
      writeRecommendationRecords(root, recommendations, preserved.records);
      upsertProjectQueue(root, preserved.records);
      preserved.migrations.forEach(({ item, fromId, fromSourceId, fromSourceAnalysisId }) => recordRecommendationActivity(root, analysis.run_id, item, item.status, "status_migrated", fromId, fromSourceId, fromSourceAnalysisId, true));
      if (preserved.migrations.length > 0) readRecommendationActivity(root);
      return { json, markdown, recommendations };
    });
  });
}
function renderComparison(comparison) {
  const repeated = comparison.repeated_signatures.length > 0 ? comparison.repeated_signatures.map((item) => `- \`${item.signature}\` \u2014 ${item.occurrences} occurrence(s) across ${item.runs.join(", ")}`).join("\n") : "- none";
  return `# Run comparison: ${comparison.comparison_id}

Schema: \`${comparison.schema_version}\`  
Runs: **${comparison.run_ids.length}**  
Eligible: **${comparison.completeness.eligible_runs}/${comparison.completeness.total_runs}**  
Average evidence completeness: **${comparison.completeness.average_score}%**

## Runs

${comparison.run_ids.map((id2) => `- ${id2}`).join("\n")}

## Repeated signatures

${repeated}
`;
}
function writeRunComparison(root, comparison) {
  return withRecommendationLock(root, () => {
    assertRecommendationSourceId(comparison.comparison_id, "comparison id");
    const comparisonsDir = path23.join(durableGuildDir(root), "analysis", "comparisons");
    const outDir = path23.join(comparisonsDir, comparison.comparison_id);
    const recommendationsDir = path23.join(durableGuildDir(root), "recommendations");
    const json = path23.join(outDir, "comparison.json");
    const markdown = path23.join(outDir, "comparison.md");
    const recommendations = path23.join(recommendationsDir, `${comparison.comparison_id}.jsonl`);
    const index = path23.join(comparisonsDir, "index.json");
    assertGeneratedRecommendations(root, comparison.recommendations, {
      sourceId: comparison.comparison_id,
      sourceAnalysisId: comparison.comparison_id,
      runIds: comparison.run_ids
    });
    const queue = path23.join(recommendationsDir, "queue.jsonl");
    const activity = path23.join(recommendationsDir, "activity.jsonl");
    return withFileTransaction(root, [json, markdown, recommendations, queue, activity, index], () => {
      const preserved = preserveRecordedStatuses(root, recommendations, comparison.recommendations, comparison.comparison_id);
      const recordedComparison = { ...comparison, recommendations: preserved.records };
      atomicWrite2(root, json, JSON.stringify(recordedComparison, null, 2) + "\n");
      atomicWrite2(root, markdown, renderComparison(recordedComparison));
      writeRecommendationRecords(root, recommendations, preserved.records);
      upsertProjectQueue(root, preserved.records);
      preserved.migrations.forEach(({ item, fromId, fromSourceId, fromSourceAnalysisId }) => recordRecommendationActivity(root, comparison.comparison_id, item, item.status, "status_migrated", fromId, fromSourceId, fromSourceAnalysisId, true));
      if (preserved.migrations.length > 0) readRecommendationActivity(root);
      const old = readExistingContainedText(root, index);
      let entries = [];
      if (old) {
        try {
          const parsed = asRecord(JSON.parse(old));
          const values = parsed["comparisons"];
          if (Array.isArray(values)) {
            entries = values.filter((value) => {
              const item = asRecord(value);
              return typeof item["comparison_id"] === "string" && Array.isArray(item["run_ids"]) && Array.isArray(item["source_hashes"]);
            });
          }
        } catch {
        }
      }
      entries = entries.filter((item) => item.comparison_id !== comparison.comparison_id);
      entries.push({ comparison_id: comparison.comparison_id, run_ids: comparison.run_ids, source_hashes: comparison.source_hashes });
      entries.sort((a, b) => a.comparison_id.localeCompare(b.comparison_id));
      atomicWrite2(root, index, JSON.stringify({ schema_version: "guild.run_comparison_index.v1", comparisons: entries }, null, 2) + "\n");
      return { json, markdown, recommendations, index };
    });
  });
}
function discoverRunIds(root) {
  const runsDir = path23.join(durableGuildDir(root), "runs");
  let live = [];
  try {
    live = fs20.readdirSync(runsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && SAFE_ID.test(entry.name)).map((entry) => entry.name).filter((id2) => fs20.existsSync(path23.join(runsDir, id2, "run.yaml")));
  } catch {
    live = [];
  }
  const archived = listRunDirs(root).filter((run) => run.location === "archived" && SAFE_ID.test(run.run_id) && fs20.existsSync(path23.join(run.dir, "run.yaml"))).map((run) => run.run_id);
  return [.../* @__PURE__ */ new Set([...live, ...archived])].sort();
}
function resolveComparisonTarget(root, target) {
  if (target.kind !== "runs") assertSafeId(target.id, `${target.kind} id`);
  const discovered = target.kind === "runs" ? [...new Set(target.ids)].sort() : discoverRunIds(root);
  const ids = target.kind === "runs" ? discovered : discovered.filter((id2) => {
    const dir = runDir(root, id2);
    const manifest = resolveRunInputFile(dir, "run.yaml");
    const raw = manifest ? readText(manifest) : null;
    if (raw === null) return false;
    try {
      const manifest2 = asRecord(parseYaml(raw));
      if (target.kind === "initiative") return scalar(manifest2, "initiative_attachment") === target.id;
      const scope = scalar(manifest2, "run_scope");
      return scope === "independent" && scalar(manifest2, "independent_run_group") === target.id;
    } catch {
      return false;
    }
  });
  ids.forEach((id2) => assertSafeId(id2, "run id"));
  const analyses = ids.map((id2) => analyzeRun(root, id2));
  if (target.kind === "initiative") {
    return analyses.filter((analysis) => analysis.identity.initiative_id === target.id);
  }
  if (target.kind === "independent") {
    return analyses.filter((analysis) => analysis.identity.independent_group_id === target.id);
  }
  return analyses;
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
var metricTotal = (analysis, metric) => metric === "duration_ms" ? analysis.usage.duration_ms : analysis.usage.tokens[metric];
function compareUsageOutlier(sorted) {
  const metrics = {};
  const refs = [];
  const comparable = /* @__PURE__ */ new Set();
  let observed = false;
  let zeroMedian = false;
  for (const metric of USAGE_METRICS) {
    let metricObserved = false;
    let metricZeroMedian = false;
    const complete = {};
    const partial = {};
    const unknown = [];
    const cohorts = /* @__PURE__ */ new Map();
    for (const analysis of sorted) {
      const availability = analysis.usage.availability?.[metric];
      if (!availability || availability.state === "unobserved") {
        unknown.push(analysis.run_id);
        continue;
      }
      if (availability.state === "partial") {
        partial[analysis.run_id] = metricTotal(analysis, metric);
        continue;
      }
      complete[analysis.run_id] = metricTotal(analysis, metric);
      const cohort = analysis.diagnostics?.cohort;
      if (!analysis.eligible || !cohort || Object.values(cohort).some((value) => value === null)) continue;
      const key = canonicalJson3(cohort);
      cohorts.set(key, [...cohorts.get(key) ?? [], analysis]);
    }
    const evaluated = [...cohorts.entries()].filter(([, runs]) => runs.length >= OUTLIER_MIN_COHORT).map(([key, runs]) => {
      const middle = median(runs.map((analysis) => metricTotal(analysis, metric)));
      if (middle <= 0) {
        zeroMedian = true;
        metricZeroMedian = true;
      }
      const outliers = middle > 0 ? runs.filter((analysis) => metricTotal(analysis, metric) > 2 * middle) : [];
      runs.forEach((analysis) => comparable.add(analysis.run_id));
      outliers.forEach((analysis) => refs.push(...analysis.usage.availability?.[metric].evidence_refs ?? []));
      if (middle > 0) {
        observed = true;
        metricObserved = true;
      }
      return { cohort: sha2564(key).slice(0, 16), runs: runs.map((analysis) => analysis.run_id), median: middle, outliers: middle > 0 ? outliers.map((analysis) => analysis.run_id) : null };
    }).sort((a, b) => a.cohort.localeCompare(b.cohort));
    metrics[metric] = {
      state: metricObserved ? "observed" : "unobservable",
      reason: metricObserved ? null : metricZeroMedian ? "zero_median" : "insufficient_comparable_cohort",
      complete_totals: complete,
      partial_subtotals: partial,
      unknown,
      cohorts: evaluated
    };
  }
  return {
    detector: "usage_outlier",
    state: observed ? "observed" : "unobservable",
    value: { min_cohort: OUTLIER_MIN_COHORT, metrics },
    evidence_refs: sortedUnique(refs),
    reason: observed ? null : zeroMedian ? "zero_median" : "insufficient_comparable_cohort",
    comparable: [...comparable].sort()
  };
}
function detectorValue(analysis, detector) {
  return analysis.diagnostics?.results.find((item) => item.detector === detector) ?? null;
}
function compareDiagnostics(sorted) {
  const eligible = sorted.filter((analysis) => analysis.eligible);
  const dimensions = DETECTOR_IDS.map((detector) => {
    const byRun = Object.fromEntries(sorted.map((analysis) => {
      const item = detectorValue(analysis, detector);
      return [analysis.run_id, { state: item?.state ?? "legacy_unknown", eligible: analysis.eligible, value: item?.value ?? {} }];
    }));
    const states = eligible.map((analysis) => byRun[analysis.run_id].state);
    const observedRuns = eligible.filter((analysis) => byRun[analysis.run_id].state === "observed").map((analysis) => analysis.run_id);
    const refs = eligible.flatMap((analysis) => detectorValue(analysis, detector)?.evidence_refs ?? []);
    let state = states.includes("observed") ? "observed" : states.includes("ambiguous") ? "ambiguous" : "unobservable";
    let reason = state === "unobservable" ? eligible.length === 0 ? "no_eligible_runs" : "no_observations" : null;
    let value = {};
    let comparable = observedRuns;
    if (detector === "usage_outlier") {
      const outlier = compareUsageOutlier(sorted);
      return { detector, state: outlier.state, value: outlier.value, evidence_refs: outlier.evidence_refs, reason: outlier.reason, by_run: byRun, comparable_runs: outlier.comparable };
    }
    if (detector === "instruction_following") {
      const scopes = Object.fromEntries(observedRuns.map((runId) => [runId, byRun[runId].value["requirement_hashes"] ?? []]));
      const distinct = new Set(Object.values(scopes).map((hashes) => hashes.join(",")));
      value = {
        by_aggregate: Object.fromEntries(["satisfied", "violated", "ambiguous", "unobservable"].map((status) => [
          status,
          eligible.filter((analysis) => byRun[analysis.run_id].value["aggregate"] === status).map((analysis) => analysis.run_id)
        ])),
        requirement_scopes: scopes
      };
      if (distinct.size > 1) {
        state = "ambiguous";
        reason = "incomparable_declared_scopes";
        comparable = [];
      }
    }
    if (detector === "repeated_mistake") {
      const clusters2 = /* @__PURE__ */ new Map();
      for (const analysis of eligible) {
        for (const cluster of byRun[analysis.run_id].value["clusters"] ?? []) {
          const current = clusters2.get(String(cluster["signature"])) ?? { runs: /* @__PURE__ */ new Set(), occurrences: 0, phases: /* @__PURE__ */ new Set() };
          current.runs.add(analysis.run_id);
          current.occurrences += Number(cluster["attempts"]);
          current.phases.add(String(cluster["phase"] ?? "-"));
          clusters2.set(String(cluster["signature"]), current);
        }
      }
      value = {
        cross_run_clusters: [...clusters2.entries()].filter(([, item]) => item.runs.size >= REPEAT_THRESHOLD).map(([signature, item]) => ({ signature, runs: [...item.runs].sort(), occurrences: item.occurrences, phases: [...item.phases].sort() })).sort((a, b) => a.signature.localeCompare(b.signature))
      };
    }
    return { detector, state, value, evidence_refs: sortedUnique(refs), reason, by_run: byRun, comparable_runs: comparable };
  });
  const clusters = /* @__PURE__ */ new Map();
  for (const analysis of eligible) {
    for (const item of detectorValue(analysis, "recommendation_scope")?.value["supported"] ?? []) {
      const key = `${item.scope}|${item.kind}|${item.target}`;
      const current = clusters.get(key) ?? { ...item, runs: /* @__PURE__ */ new Set() };
      current.runs.add(analysis.run_id);
      clusters.set(key, current);
    }
  }
  return {
    contract: DIAGNOSTICS_CONTRACT,
    runs: sorted.map((analysis) => ({ run_id: analysis.run_id, source_hash: analysis.source_hash, input_hash: analysis.diagnostics?.input_hash ?? null, eligible: analysis.eligible })),
    dimensions,
    recommendation_clusters: [...clusters.values()].filter((item) => item.runs.size >= REPEAT_THRESHOLD).map((item) => ({ scope: item.scope, kind: item.kind, target: item.target, runs: [...item.runs].sort() })).sort((a, b) => `${a.scope}|${a.kind}|${a.target}`.localeCompare(`${b.scope}|${b.kind}|${b.target}`))
  };
}
function compareRuns(analyses) {
  if (analyses.length < 2) throw new Error("comparison requires at least two run analyses");
  const sorted = [...analyses].sort((a, b) => a.run_id.localeCompare(b.run_id));
  const clusters = /* @__PURE__ */ new Map();
  for (const analysis of sorted.filter((item) => item.eligible)) {
    for (const item of analysis.findings) {
      const current = clusters.get(item.signature) ?? { runs: /* @__PURE__ */ new Set(), occurrences: 0, refs: /* @__PURE__ */ new Set(), severity: item.severity, kinds: /* @__PURE__ */ new Set() };
      current.runs.add(analysis.run_id);
      current.occurrences += 1;
      item.evidence_refs.forEach((ref) => current.refs.add(ref));
      current.kinds.add(item.kind);
      clusters.set(item.signature, current);
    }
  }
  const repeated = [...clusters.entries()].filter(([, value]) => value.runs.size >= 2 || value.occurrences >= 2).map(([signature, value]) => ({ signature, runs: [...value.runs].sort(), occurrences: value.occurrences })).sort((a, b) => a.signature.localeCompare(b.signature));
  const material = sorted.map((analysis) => `${analysis.run_id}:${analysis.source_hash}`).join("|");
  const comparisonId = stableId("comparison", material);
  const recommendations = repeated.map((cluster) => {
    const source = clusters.get(cluster.signature);
    const scope = source?.kinds.has("telemetry_gap") ? "plugin" : "project";
    const kind = scope === "plugin" ? "telemetry_gap" : "update_workflow";
    const refs = [...source?.refs ?? []].sort();
    const signature = evidenceSignature(scope, kind, refs);
    return {
      schema_version: "guild.recommendation.v1",
      id: stableId("rec", signature),
      source_id: comparisonId,
      source_analysis_id: comparisonId,
      scope,
      kind,
      confidence: "high",
      severity: "medium",
      evidence_refs: refs,
      evidence_signature: signature,
      affected_runs: cluster.runs,
      proposed_action: `Address repeated cross-run signature ${cluster.signature}`,
      status: "proposed",
      ...recommendationRoutingFields(scope)
    };
  });
  return {
    schema_version: "guild.run_comparison.v1",
    comparison_id: comparisonId,
    run_ids: sorted.map((analysis) => analysis.run_id),
    source_hashes: sorted.map((analysis) => analysis.source_hash),
    completeness: {
      eligible_runs: sorted.filter((analysis) => analysis.eligible).length,
      total_runs: sorted.length,
      average_score: Math.round(sorted.reduce((sum, analysis) => sum + analysis.completeness.score, 0) / sorted.length)
    },
    repeated_signatures: repeated,
    recommendations,
    diagnostics: compareDiagnostics(sorted)
  };
}
function routeRecommendation(recommendation) {
  if (!RECOMMENDATION_SCOPES.has(recommendation.scope)) throw new Error(`invalid recommendation scope: ${String(recommendation.scope)}`);
  return routingForScope(recommendation.scope);
}
function decideRecommendationUnlocked(root, sourceId, recommendationId, decision) {
  if (decision !== "accept" && decision !== "reject") throw new Error("recommendation decision must be accept or reject");
  const source = recommendationSourceFile(root, sourceId);
  assertSafeId(recommendationId, "recommendation id");
  const current = readRecommendationRecords(root, source, true, sourceId, canonicalSourceAnalysisId(root, sourceId)).find((item) => item.id === recommendationId);
  if (!current) throw new Error(`recommendation ${recommendationId} was not found in ${sourceId}`);
  if (decision === "reject") {
    if (!["proposed", "rejected"].includes(current.status)) {
      throw new Error(`cannot reject a recommendation with status ${current.status}`);
    }
    const updated2 = rewriteRecommendation(root, sourceId, recommendationId, "rejected", "recommendation_rejected");
    return { source_id: sourceId, recommendation_id: recommendationId, status: updated2.status, effect: "recommendation_rejected" };
  }
  if (current.scope === "project") {
    if (!["proposed", "queued"].includes(current.status)) throw new Error(`cannot queue a recommendation with status ${current.status}`);
    const updated2 = rewriteRecommendation(root, sourceId, recommendationId, "queued", "project_proposal_queued");
    return { source_id: sourceId, recommendation_id: recommendationId, status: updated2.status, effect: "project_proposal_queued" };
  }
  if (!["proposed", "accepted"].includes(current.status)) throw new Error(`cannot accept a recommendation with status ${current.status}`);
  const draft = path23.join(durableGuildDir(root), "recommendations", "drafts", `${recommendationId}.md`);
  assertOutputContained(root, draft);
  const updatedCandidate = { ...current, status: "accepted" };
  const body = `# Guild plugin recommendation draft: ${updatedCandidate.id}

Status: accepted locally; external filing has not occurred.

## Proposed action

${updatedCandidate.proposed_action}

## Evidence

${updatedCandidate.evidence_refs.map((ref) => `- \`${ref}\``).join("\n")}
`;
  const draftBefore = readExistingContainedText(root, draft);
  let updated;
  try {
    atomicWrite2(root, draft, body);
    updated = rewriteRecommendation(root, sourceId, recommendationId, "accepted", "plugin_draft_written");
  } catch (error) {
    restoreRecommendationFile(root, draft, draftBefore);
    throw error;
  }
  return { source_id: sourceId, recommendation_id: recommendationId, status: updated.status, effect: "plugin_draft_written", draft };
}
function decideRecommendation(root, sourceId, recommendationId, decision, expected) {
  assertSafeId(recommendationId, "recommendation id");
  assertRecommendationSourceId(sourceId, "recommendation source id");
  assertExpectedContextShape(expected);
  return withRecommendationLock(root, () => {
    assertDecisionContext(root, sourceId, expected);
    return withFileTransaction(root, [
      recommendationSourceFile(root, sourceId),
      path23.join(durableGuildDir(root), "recommendations", "queue.jsonl"),
      path23.join(durableGuildDir(root), "recommendations", "activity.jsonl"),
      path23.join(durableGuildDir(root), "recommendations", "drafts", `${recommendationId}.md`)
    ], () => decideRecommendationUnlocked(root, sourceId, recommendationId, decision));
  });
}
function updateRecommendationStatusUnlocked(root, sourceId, recommendationId, status) {
  if (!RECOMMENDATION_STATUSES.has(status)) throw new Error(`invalid recommendation status: ${String(status)}`);
  const source = recommendationSourceFile(root, sourceId);
  const current = readRecommendationRecords(root, source, true, sourceId, canonicalSourceAnalysisId(root, sourceId)).find((item) => item.id === recommendationId);
  if (!current) throw new Error(`recommendation ${recommendationId} was not found in ${sourceId}`);
  if (current.status !== status) {
    const allowed = authorizedProgressTransition(current.scope, current.status, status);
    if (!allowed) throw new Error(`status transition ${current.status} -> ${status} is not authorized for ${current.scope} scope or lacks approval`);
  }
  const updated = rewriteRecommendation(root, sourceId, recommendationId, status, "status_recorded");
  return { source_id: sourceId, recommendation_id: recommendationId, status: updated.status, effect: "status_recorded" };
}
function updateRecommendationStatus(root, sourceId, recommendationId, status) {
  assertSafeId(recommendationId, "recommendation id");
  return withRecommendationLock(root, () => withFileTransaction(root, [
    recommendationSourceFile(root, sourceId),
    path23.join(durableGuildDir(root), "recommendations", "queue.jsonl"),
    path23.join(durableGuildDir(root), "recommendations", "activity.jsonl")
  ], () => updateRecommendationStatusUnlocked(root, sourceId, recommendationId, status)));
}

// src/domains/telemetry/analysis/run-sinks.ts
var fs21 = __toESM(require("fs"));
var path24 = __toESM(require("path"));
var BACKEND_DEGRADATION_SINK = "logs/backend-degradation.jsonl";
var TIER_DISPATCH_SINK = "logs/tier-dispatch.jsonl";
var BACKEND_DEGRADATION_SCHEMA = "guild.backend_degradation.v1";
var TIER_DISPATCH_SCHEMA = "guild.tier_dispatch.v1";
var UNTIERED_REASON = "missing_model";
function readSinkRaw(runDir2, relPath2, expectedSchema) {
  let content;
  try {
    content = fs21.readFileSync(path24.join(runDir2, relPath2), "utf8");
  } catch (err) {
    if (err?.code === "ENOENT") return { rows: [], anomalies: 0 };
    return { rows: [], anomalies: 1 };
  }
  const rows = [];
  let anomalies = 0;
  for (const line of content.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    let v;
    try {
      v = JSON.parse(t);
    } catch {
      anomalies++;
      continue;
    }
    if (!v || typeof v !== "object" || Array.isArray(v)) {
      anomalies++;
      continue;
    }
    if (expectedSchema !== void 0 && v.schema_version !== expectedSchema) {
      anomalies++;
      continue;
    }
    rows.push(v);
  }
  return { rows, anomalies };
}
function tally(values) {
  const m = /* @__PURE__ */ new Map();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return Array.from(m.entries()).map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}
function summarizeBackendDegradations(rows) {
  const receipts = rows.filter((r) => r.schema_version === BACKEND_DEGRADATION_SCHEMA);
  return {
    count: receipts.length,
    byReason: tally(receipts.map((r) => String(r.reason ?? "unknown"))).map((t) => ({
      reason: t.value,
      count: t.count
    })),
    byDecision: tally(receipts.map((r) => String(r.decision ?? "unknown"))).map((t) => ({
      decision: t.value,
      count: t.count
    })),
    receipts
  };
}
function summarizeTierDispatch(rows) {
  const receipts = rows.filter((r) => r.schema_version === TIER_DISPATCH_SCHEMA);
  const violations = receipts.filter((r) => String(r.decision) !== "pass");
  const untieredCount = receipts.filter((r) => String(r.reason) === UNTIERED_REASON).length;
  return {
    total: receipts.length,
    violationCount: violations.length,
    untieredCount,
    violations,
    byReason: tally(violations.map((r) => String(r.reason ?? "unknown"))).map((t) => ({
      reason: t.value,
      count: t.count
    })),
    byDecision: tally(violations.map((r) => String(r.decision ?? "unknown"))).map((t) => ({
      decision: t.value,
      count: t.count
    }))
  };
}
function loadRunSinks(runDir2) {
  const deg = readSinkRaw(runDir2, BACKEND_DEGRADATION_SINK, BACKEND_DEGRADATION_SCHEMA);
  const tier = readSinkRaw(runDir2, TIER_DISPATCH_SINK, TIER_DISPATCH_SCHEMA);
  return {
    runDir: runDir2,
    degradations: summarizeBackendDegradations(deg.rows),
    tier: summarizeTierDispatch(tier.rows),
    parseErrors: deg.anomalies + tier.anomalies
  };
}
function loadRunSinksThroughChain(runDir2, origins) {
  const deg = readSinkRaw(runDir2, BACKEND_DEGRADATION_SINK, BACKEND_DEGRADATION_SCHEMA);
  const tier = readSinkRaw(runDir2, TIER_DISPATCH_SINK, TIER_DISPATCH_SCHEMA);
  const degRows = [...deg.rows];
  const tierRows = [...tier.rows];
  let anomalies = deg.anomalies + tier.anomalies;
  for (const origin of origins) {
    const lanes = new Set(origin.laneIds);
    const counts = (r) => typeof r.lane_id !== "string" || lanes.has(r.lane_id);
    const od = readSinkRaw(origin.runDir, BACKEND_DEGRADATION_SINK, BACKEND_DEGRADATION_SCHEMA);
    const ot = readSinkRaw(origin.runDir, TIER_DISPATCH_SINK, TIER_DISPATCH_SCHEMA);
    degRows.push(...od.rows.filter(counts));
    tierRows.push(...ot.rows.filter(counts));
    anomalies += od.anomalies + ot.anomalies;
  }
  return { runDir: runDir2, degradations: summarizeBackendDegradations(degRows), tier: summarizeTierDispatch(tierRows), parseErrors: anomalies };
}
function isRunSinkDirty(a) {
  return a.degradations.count > 0 || a.tier.violationCount > 0 || a.parseErrors > 0;
}
function sinkAuditFrontmatterLines(a) {
  return [
    `backend_degradations: ${a.degradations.count}`,
    `tier_violations: ${a.tier.violationCount}`,
    `untiered_dispatches: ${a.tier.untieredCount}`,
    `sink_parse_errors: ${a.parseErrors}`
  ];
}
function renderSinkAuditSection(a) {
  const { degradations: d, tier: t } = a;
  const body = [];
  if (!isRunSinkDirty(a)) {
    body.push(
      `Clean \u2014 no backend degradations, no tier-contract violations` + (t.total > 0 ? ` (${t.total} dispatch receipt(s), all compliant).` : ".")
    );
    return ["## Sink audit", "", body.join("\n")].join("\n");
  }
  if (d.count > 0) {
    body.push(`- **backend degradations: ${d.count}** \u2014 a lane ran on a downgraded backend.`);
    for (const r of d.byReason) body.push(`  - reason \`${r.reason}\`: ${r.count}`);
    for (const r of d.byDecision) body.push(`  - decision \`${r.decision}\`: ${r.count}`);
  }
  if (t.violationCount > 0) {
    body.push(
      `- **tier-contract violations: ${t.violationCount}** of ${t.total} dispatch receipt(s) \u2014 ${t.untieredCount} un-tiered (\`${UNTIERED_REASON}\`).`
    );
    for (const r of t.byReason) body.push(`  - reason \`${r.reason}\`: ${r.count}`);
    for (const r of t.byDecision) body.push(`  - decision \`${r.decision}\`: ${r.count}`);
  }
  if (a.parseErrors > 0) {
    body.push(
      `- **unverifiable sink records: ${a.parseErrors}** \u2014 treated as DIRTY (fail-closed): a corrupt/truncated line, a wrong-schema record, or an unreadable sink may hide a real degradation or tier violation. Inspect the raw jsonl.`
    );
  }
  return ["## Sink audit", "", body.join("\n")].join("\n");
}
function sinkAuditReflectionHint(a) {
  if (!isRunSinkDirty(a)) return null;
  const parts = [];
  if (a.degradations.count > 0) parts.push(`${a.degradations.count} backend degradation(s)`);
  if (a.tier.violationCount > 0)
    parts.push(
      `${a.tier.violationCount} tier-contract violation(s) (${a.tier.untieredCount} un-tiered)`
    );
  if (a.parseErrors > 0) parts.push(`${a.parseErrors} unverifiable sink record(s)`);
  return `- dispatch-integrity: ${parts.join(", ")} \u2014 see the Sink audit section; a downgraded/un-tiered run must not close clean.`;
}

// src/domains/security/policy/safe-object.ts
var PROTO_POISON_KEYS = sealSet(["__proto__", "prototype", "constructor"], "PROTO_POISON_KEYS");

// src/domains/security/policy/authorization.ts
var ACTOR_KINDS = Object.freeze(["lead", "lane", "machinery"]);
var OPERATIONS = Object.freeze(["read", "write", "call", "approve"]);
var PREDICATES = Object.freeze([
  "own_run",
  "own_lane_files",
  "machinery_contract",
  "context_manager_path",
  "not_tool_approval",
  "approval_pin_matches",
  "definition_lists_tool"
]);
var AUTHORIZATION_SWITCHES = Object.freeze({
  /** The lead writes the wiki only through the journaled wiki write (`wiki-write`, commitWikiPage). */
  lead_wiki_direct_write_deny: true
});
var allow = (reason) => Object.freeze({ effect: "allow", reason });
var ask = (reason) => Object.freeze({ effect: "ask", reason });
var deny = (reason, sw) => Object.freeze({ effect: "deny", reason, ...sw ? { switch: sw } : {} });
var allowIf = (reason, ...predicates) => Object.freeze({ effect: "allow_if", predicates: Object.freeze(predicates), reason });
var WRITES = {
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
var CALLS = {
  lead: allowIf("the lead runs a project tool whose approval pin matches its definition", "approval_pin_matches"),
  lane: allowIf("a lane worker runs only pinned project tools its definition lists", "approval_pin_matches", "definition_lists_tool"),
  machinery: deny("machinery agents run no project tools")
};
var APPROVE = deny("a tool's approval.json is written only by `guild tool approve`, run by a person at a terminal");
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
var AUTHORIZATION_TABLE = Object.freeze(buildTable());
var BY_KEY = new Map(AUTHORIZATION_TABLE.map((r) => [`${r.actor}|${r.resource}|${r.operation}`, r]));
var MACHINERY_AGENTS = Object.freeze(["advisor", "context-manager", "developer", "team-lead"]);
var LANE_ENV_VARS = Object.freeze(["GUILD_TASK_ID", "GUILD_LANE_ID", "GUILD_TASK_CELL_INSTANCE_ID"]);

// src/domains/security/scrub/redact-log.ts
var TOKEN_REDACTED = "[REDACTED_TOKEN]";
var PATH_REDACTED = "[REDACTED]";
var KV_REDACTED = "[REDACTED]";
var HIGH_ENTROPY_REDACTED = "<HIGH_ENTROPY_REDACTED>";
var TRUNCATION_SUFFIX = "... [TRUNCATED]";
var FIELD_SIZE_CAP_BYTES = 4 * 1024;
var TOKEN_SHAPE_PATTERNS = Object.freeze([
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
function redactTokenShapes(input) {
  let out = input;
  for (const re of TOKEN_SHAPE_PATTERNS) {
    out = out.replace(new RegExp(re.source, re.flags), TOKEN_REDACTED);
  }
  return out;
}
var SENSITIVE_HOME_DIRS = Object.freeze([
  ".claude",
  ".codex",
  ".ssh",
  ".aws",
  ".gnupg"
]);
var HOME_DIR_PATTERN = /(~|\/Users\/[^/\s]+|\/home\/[^/\s]+)\/(\.claude|\.codex|\.ssh|\.aws|\.gnupg)\/[^\s'"]+/g;
function redactHomeDirPaths(input) {
  return input.replace(HOME_DIR_PATTERN, (_match, root, dir) => {
    return `${root}/${dir}/${PATH_REDACTED}`;
  });
}
var KV_SECRET_PATTERN = /\b(password|token|api[_-]?key|secret|authorization|bearer)(\s*[:=]\s*)(\S+)/gi;
function redactKeyValueSecrets(input) {
  return input.replace(
    KV_SECRET_PATTERN,
    (_match, key, sep8) => `${key}${sep8}${KV_REDACTED}`
  );
}
var PATH_TOKEN_CHAR = /[A-Za-z0-9._/-]/;
var PATH_SHAPE = /^(?:\.{1,2}\/)?[A-Za-z0-9_][A-Za-z0-9._-]*(?:\/[A-Za-z0-9._-]+)+$/;
var DOT_GUILD_PATH_SHAPE = /^(?:\.{1,2}\/)?\.guild(?:\/[A-Za-z0-9._-]+)+$/;
var DOT_GUILD_ROOTS = /* @__PURE__ */ new Set([
  "agents",
  "artifacts",
  "context",
  "evolve",
  "indexes",
  "init",
  "initiatives",
  "knowledge",
  "loops",
  "memory",
  "plan",
  "prd",
  "raw",
  "reflections",
  "runs",
  "skills",
  "spec",
  "team",
  "teams",
  "wiki",
  "workflows",
  "workspace",
  "workspace-knowledge"
]);
var PATH_EXTENSION = /\.[A-Za-z0-9]{1,8}$/;
var MAX_PATH_TOKEN_LEN = 512;
function allWordsWordish(words) {
  let opaqueBudget = 1;
  for (const word of words) {
    if (word.length === 0 || word.length >= 20) return false;
    let upper = 0;
    let lower = 0;
    let digits = 0;
    for (const ch of word) {
      if (ch >= "a" && ch <= "z") lower++;
      else if (ch >= "A" && ch <= "Z") upper++;
      else digits++;
    }
    if (lower === 0) {
      if (word.length > 8) return false;
      if (word.length > 2 && --opaqueBudget < 0) return false;
    } else if (upper > 3 || digits > 4) {
      return false;
    }
  }
  return true;
}
function isSafeDotGuildToken(token) {
  const normalized = token.replace(/^(?:\.{1,2}\/)?\.guild\//, "");
  const root = normalized.split("/", 1)[0] ?? "";
  if (!DOT_GUILD_ROOTS.has(root)) return false;
  const runNormalized = normalized.replace(
    /(^|\/)run-\d{8}-\d{6}-/g,
    "$1run-"
  );
  const words = runNormalized.split(/[/._-]+/).filter(Boolean);
  let opaqueBudget = 1;
  let numericWords = 0;
  for (const word of words) {
    if (word.length === 0 || word.length >= 20) return false;
    if (/^[a-z][a-z0-9]*$/.test(word)) continue;
    if (/^\d+$/.test(word)) {
      numericWords += 1;
      if (numericWords > 3) return false;
      if (word.length > 2 && --opaqueBudget < 0) return false;
      continue;
    }
    if (/^[A-Z][A-Z0-9]{0,7}$/.test(word)) {
      if (word.length > 2 && --opaqueBudget < 0) return false;
      continue;
    }
    return false;
  }
  return true;
}
function isRelativePathToken(candidate, fullInput, matchIndex) {
  if (candidate.includes("+") || candidate.includes("=")) return false;
  let start = matchIndex;
  const startFloor = Math.max(0, matchIndex - MAX_PATH_TOKEN_LEN);
  while (start > startFloor && PATH_TOKEN_CHAR.test(fullInput[start - 1])) start--;
  if (start === startFloor && start > 0 && PATH_TOKEN_CHAR.test(fullInput[start - 1])) {
    return false;
  }
  let end = matchIndex + candidate.length;
  const endCeil = Math.min(fullInput.length, end + MAX_PATH_TOKEN_LEN);
  while (end < endCeil && PATH_TOKEN_CHAR.test(fullInput[end])) end++;
  if (end === endCeil && end < fullInput.length && PATH_TOKEN_CHAR.test(fullInput[end])) {
    return false;
  }
  const token = fullInput.slice(start, end);
  if (token.length > MAX_PATH_TOKEN_LEN) return false;
  const isDotGuildPath = DOT_GUILD_PATH_SHAPE.test(token);
  if (!PATH_SHAPE.test(token) && !isDotGuildPath) return false;
  const slashCount = token.split("/").length - 1;
  if (slashCount < 2 && !PATH_EXTENSION.test(token)) return false;
  if (isDotGuildPath) return isSafeDotGuildToken(token);
  return allWordsWordish(token.split(/[/._-]+/).filter(Boolean));
}
function isWhitelistedHighEntropy(candidate, fullInput, matchIndex) {
  if (matchIndex >= 4 && fullInput.slice(matchIndex - 4, matchIndex) === "run-") {
    return true;
  }
  const lookBackStart = Math.max(0, matchIndex - 16);
  const before = fullInput.slice(lookBackStart, matchIndex).toLowerCase();
  if (/\b(commit|sha|tree|parent|head|merge|object|branch)\s*[:=]?\s*$/.test(before)) {
    return true;
  }
  if (/^[0-9a-f]{40}$/.test(candidate) || /^[0-9a-f]{64}$/.test(candidate)) {
    return true;
  }
  if (isRelativePathToken(candidate, fullInput, matchIndex)) {
    return true;
  }
  return false;
}
var HIGH_ENTROPY_PATTERN = /[A-Za-z0-9+/=]{20,}/g;
function redactHighEntropy(input) {
  return input.replace(HIGH_ENTROPY_PATTERN, (match, offset) => {
    if (isWhitelistedHighEntropy(match, input, offset)) {
      return match;
    }
    return HIGH_ENTROPY_REDACTED;
  });
}
function truncateToCap(input, cap = FIELD_SIZE_CAP_BYTES) {
  const byteLen = Buffer.byteLength(input, "utf8");
  if (byteLen <= cap) return input;
  const buf = Buffer.from(input, "utf8");
  const truncated = buf.slice(0, cap).toString("utf8");
  const cleaned = truncated.replace(/\uFFFD+$/u, "");
  return cleaned + TRUNCATION_SUFFIX;
}
function redactField(input, cap = FIELD_SIZE_CAP_BYTES) {
  if (typeof input !== "string") return input;
  let out = redactTokenShapes(input);
  out = redactHomeDirPaths(out);
  out = redactKeyValueSecrets(out);
  out = redactHighEntropy(out);
  out = truncateToCap(out, cap);
  return out;
}
var REDACTABLE_FIELD_NAMES = Object.freeze([
  "command_redacted",
  "result_excerpt_redacted",
  "payload_excerpt_redacted",
  "prompt_excerpt",
  "assumption_text",
  "result"
]);
var REDACTABLE_FIELDS = sealSet(REDACTABLE_FIELD_NAMES, "REDACTABLE_FIELDS");
function redactEventFields(event, cap = FIELD_SIZE_CAP_BYTES) {
  const out = { ...event };
  for (const [k, v] of Object.entries(out)) {
    if (REDACTABLE_FIELDS.has(k) && typeof v === "string") {
      out[k] = redactField(v, cap);
    }
  }
  return out;
}

// src/domains/security/events/events.ts
var SECURITY_EVENT_TYPES = Object.freeze([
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
var KNOWN_GUILD_HOST_KINDS = Object.freeze([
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
var KNOWN_GUILD_HOST_ID_SET = new Set(KNOWN_GUILD_HOST_KINDS);

// src/domains/security/scrub/secret-patterns.ts
var SECRET_PATTERNS = Object.freeze([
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

// src/domains/security/policy/share-set.ts
var path25 = __toESM(require("path"));

// src/domains/security/scrub/scrub-redact.ts
var OPERATOR_PATH_RE = /\/Users\/[^/\s]+\/Projects\/[^/\s]+/g;
var WORKSPACE_ROOT_MARKER = "<workspace-root>";
var TILDE_CLAUDE_PROJECT_RE = /~\/\.claude\/projects\/-Users-[^/\s]+-Projects-[^/\s]+/g;
var OPERATOR_MEMORY_ROOT_MARKER = "<operator-memory-root>";
var PRIVATE_HOME_PATH_RE = /\/(?:Users|home)\/[A-Za-z0-9._-]+(?=[/\s"',:;)\]}]|$)/g;
var PRIVATE_HOME_MARKER = "<private-home>";
function redact(content) {
  let opPaths = 0;
  let out = content.replace(OPERATOR_PATH_RE, () => {
    opPaths++;
    return WORKSPACE_ROOT_MARKER;
  });
  out = out.replace(TILDE_CLAUDE_PROJECT_RE, () => {
    opPaths++;
    return OPERATOR_MEMORY_ROOT_MARKER;
  });
  out = out.replace(PRIVATE_HOME_PATH_RE, () => {
    opPaths++;
    return PRIVATE_HOME_MARKER;
  });
  const secrets = [];
  const lines = out.split("\n");
  out = lines.map((line, i) => {
    let l = line;
    for (const [re, label] of SECRET_PATTERNS) {
      const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      if (g.test(l)) {
        secrets.push({ category: label, line: i + 1 });
        l = l.replace(
          new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"),
          `<SECRET-REDACTED:${label}>`
        );
      }
    }
    return l;
  }).join("\n");
  return { out, opPaths, secrets };
}

// src/domains/security/policy/share-set.ts
var SHARED_SCRUBBED_NAMES = sealSet([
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
var CANONICAL_RUN_LOG = path25.join("logs", "v1.4-events.jsonl");
var UNSHARED_RUN_CONTAINERS = sealSet(["_failed-start", "_archive"], "UNSHARED_RUN_CONTAINERS");

// src/domains/security/scrub/prose-scrub.ts
var PROSE_SECRET_LABELS = /* @__PURE__ */ new Set([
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
var TOKEN_SHAPE_EXTRAS = [
  ["\\bgithub_pat_", "GitHub fine-grained token"],
  ["\\beyJ", "JWT"]
];
var PROSE_CREDENTIAL_PATTERNS = deepFreeze([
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
var PROSE_WRITE_TOOLS = sealSet(["Write", "Edit", "MultiEdit"]);

// src/domains/security/policy/privileged-actions.ts
var RELEASE_LIKE_ROOTS = Object.freeze(["release", "publish", "deploy", "rollout"]);
var RELEASE_LIKE_TOKENS = Object.freeze(["ship", "merge", "promote"]);
var PRIVILEGED_ROOTS = Object.freeze(["permission", "credential", "secret", "privilege", "sudo"]);
var PRIVILEGED_TOKENS = Object.freeze(["grant", "grants", "admin"]);

// src/domains/security/tools/tool-manifest.ts
var EMPTY_SCHEMA = Object.freeze({ type: "object", properties: Object.freeze({}), required: Object.freeze([]) });

// src/domains/security/tools/tool-sandbox.ts
var import_node_child_process2 = require("node:child_process");
var fs22 = __toESM(require("node:fs"));
var path26 = __toESM(require("node:path"));
function realAbsolute(p) {
  const abs = path26.resolve(p);
  try {
    return fs22.realpathSync(abs);
  } catch {
    const parent = path26.dirname(abs);
    return parent === abs ? abs : path26.join(realAbsolute(parent), path26.basename(abs));
  }
}
function interpreterPrefix(argv) {
  const first = argv[0];
  if (first === void 0 || !path26.isAbsolute(first)) return null;
  return path26.dirname(path26.dirname(realAbsolute(first)));
}
var SEATBELT_BIN = "/usr/bin/sandbox-exec";
var DARWIN_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/System", "/Library", "/private/etc", "/dev", "/opt/homebrew"];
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
var seatbeltProvider = Object.freeze({
  id: "seatbelt",
  available: () => process.platform === "darwin" && fs22.existsSync(SEATBELT_BIN),
  wrap: (spec) => ({ argv: [SEATBELT_BIN, "-p", seatbeltProfile(spec), ...spec.argv] })
});
var LINUX_RUNTIME_READ = ["/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/etc"];
function findOnPath(name) {
  for (const dir of (envVar("PATH") ?? "").split(path26.delimiter).filter(Boolean)) {
    const p = path26.join(dir, name);
    try {
      if ((fs22.statSync(p).mode & 73) !== 0) return p;
    } catch {
    }
  }
  return null;
}
var bwrapUsable;
function bubblewrapUsable() {
  if (bwrapUsable !== void 0) return bwrapUsable;
  const bin = process.platform === "linux" ? findOnPath("bwrap") : null;
  bwrapUsable = bin !== null && (0, import_node_child_process2.spawnSync)(bin, ["--unshare-all", "--die-with-parent", "--ro-bind", "/", "/", "true"], { stdio: "ignore", timeout: 1e4 }).status === 0;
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
var bubblewrapProvider = Object.freeze({
  id: "bubblewrap",
  available: bubblewrapUsable,
  wrap: (spec) => ({ argv: [findOnPath("bwrap") ?? "bwrap", ...bubblewrapArgs(spec), ...spec.argv] })
});
var HOST_SANDBOX_LAUNCHERS = Object.freeze([]);
var SANDBOX_PROVIDERS = Object.freeze([bubblewrapProvider, seatbeltProvider]);

// src/domains/security/egress/knowledge-egress.ts
var EGRESS_SENSITIVITY_ORDER = Object.freeze(["public", "internal", "confidential", "restricted"]);

// src/domains/security/policy/advisor-budget.ts
var ADVISOR_BUDGET_SCHEMA = "guild.advisor_budget.v1";
var DEFAULT_ADVISOR_ROUNDS = 2;
var CONSULT_KINDS = frozenList([
  /** A real advisor escalation. THE decrementing kind. */
  "advisor",
  /** Security probe over untrusted text. Never decrements (KTD61). */
  "d-probe",
  /** The adapter's verify.after_edit hook. Never decrements. */
  "inner-verify",
  /** BM25 recall during harvest. Never decrements. */
  "harvest-bm25",
  /** Compile / SessionStart marker read. Never decrements. */
  "machinery"
]);
var ADVISOR_BUDGET_CONTRACT = deepFreeze({
  schema: ADVISOR_BUDGET_SCHEMA,
  policy_key: "advisorRounds",
  default: DEFAULT_ADVISOR_ROUNDS,
  consult_kinds: CONSULT_KINDS,
  decrementing_kinds: frozenList(["advisor"])
});

// src/domains/security/policy/confirmation-arbiter.ts
var CONFIRMATION_KEY_COMPONENTS = Object.freeze([
  "run_id",
  "purpose",
  "target_id",
  "policy_hash",
  "catalog_hash",
  "fallback_hash"
]);

// src/domains/security/policy/instance-cap.ts
var DEFAULT_MAX_INSTANCES = 4;
var INSTANCE_CAP_FAILURE = "not_authorized";
var INSTANCE_RESERVATION_SCHEMA = "guild.instance_reservation.v1";
var INSTANCE_CAP_CONTRACT = deepFreeze({
  policy_key: "dispatch.max_instances",
  default: DEFAULT_MAX_INSTANCES,
  failure: INSTANCE_CAP_FAILURE,
  admission_entry: "reserveInstance",
  reservation_schema: INSTANCE_RESERVATION_SCHEMA,
  note: "the reservation IS the attempt's live marker; there is no observe-only admission"
});

// src/domains/security/policy/isolation-guard.ts
var ISOLATION_CONTRACT = deepFreeze({
  projection: "fixed at spawn; an assignment may only narrow it",
  tool_gate: "authorizeProjectedToolCall (PreToolUse seam, disk-backed)",
  bus: TIER_BUS_CONTRACT
});

// src/domains/security/policy/no-accidental-write.ts
var yaml = loadYamlApi();
var SETTINGS_JSON_REQUIRED_KEYS = Object.freeze([
  "rigor",
  "auto_approve",
  "review",
  "host",
  "agent_mode",
  "defaults"
]);
var SETTINGS_JSON_KNOWN_KEYS = sealSet([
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
  "statusline",
  "adversarial_review_provider",
  "loops",
  "loop_cap",
  "codex_cap",
  "defaults",
  "model_policy",
  "lifetime",
  "embeddings",
  "remote_store",
  "knowledge",
  "runtime"
], "SETTINGS_JSON_KNOWN_KEYS");
var WORKSPACE_JSON_REQUIRED_KEYS = Object.freeze([
  "schema_version"
]);
var PROVENANCE_JSON_REQUIRED_KEYS = Object.freeze([
  "schema_version",
  "run_id"
]);
var TRACE_JSONL_REQUIRED_KEYS = Object.freeze([
  "ts",
  "event"
]);
var DOCS_KNOWLEDGE_FRONTMATTER_REQUIRED_KEYS = Object.freeze([
  "type",
  "owner",
  "created_at",
  "updated_at",
  "sensitivity"
]);

// src/domains/security/mcp/mcp-hash-pin.ts
var GUILD_MCP_SERVER_IDS = Object.freeze([
  "guild-knowledge",
  "guild-memory",
  "guild-telemetry",
  "wiki",
  "trace",
  "plugin_guild_guild-knowledge",
  "plugin_guild_guild-memory",
  "plugin_guild_guild-telemetry"
]);

// src/domains/security/policy/binding-path-guard.ts
var BINDING_GUARDED_TOOLS = sealSet(["Read", "Grep", "Glob", "Edit", "Write", "Bash"], "BINDING_GUARDED_TOOLS");

// src/domains/security/policy/permission-policy-schema.ts
var HOST_MODES = Object.freeze(["read_only", "ask", "accept_edits", "auto", "bypass_all"]);
var GUILD_GATES = Object.freeze(["ask", "auto-safe", "ask-on-block", "never-auto"]);
var PHASES = Object.freeze(["init", "ideate", "plan", "build", "qa", "ops"]);
var GATE_TYPES = Object.freeze(["plan", "qa", "release", "ops", "security", "destructive"]);
var BYPASS_POLICIES = Object.freeze(["audit", "allow", "deny"]);
var NEVER_AUTONOMOUS_GATES = sealSet(["ops", "destructive"], "NEVER_AUTONOMOUS_GATES");
var ALWAYS_ASK_HARD_SET = sealSet(["release", "security", "ops", "destructive"], "ALWAYS_ASK_HARD_SET");
var HOST_MODE_SET = new Set(HOST_MODES);
var GUILD_GATE_SET = new Set(GUILD_GATES);
var BYPASS_SET = new Set(BYPASS_POLICIES);

// src/domains/security/egress/cloud-task-packet.ts
var ORIGIN_HOSTS = Object.freeze(["claude-code", "codex-local"]);
var ISOLATION_KINDS = Object.freeze(["cloud_container", "worktree", "none"]);
var EXPECTED_OUTPUT_KINDS = Object.freeze([
  "handoff_receipt",
  "pr_or_patch",
  "evidence"
]);
var HANDOFF_RECEIPT_MODES = Object.freeze(["canonical"]);
var QUARANTINE_KINDS = Object.freeze(["web", "issue", "external_doc"]);
var CANONICAL_EXCLUDED_PATHS = Object.freeze([
  `${GUILD_DIR_NAME}/runs/*/logs/`,
  `${GUILD_DIR_NAME}/runs/*/events.ndjson`,
  `${GUILD_DIR_NAME}/.lock`,
  `${GUILD_DIR_NAME}/runs/*/cloud-packets/`,
  ".env",
  "**/*secret*",
  "**/.git/**"
]);
var ORIGIN_HOST_SET = new Set(ORIGIN_HOSTS);
var EXPECTED_OUTPUT_SET = new Set(EXPECTED_OUTPUT_KINDS);
var QUARANTINE_KIND_SET = new Set(QUARANTINE_KINDS);

// src/domains/telemetry/analysis/trace-analysis-v3.ts
var TRACE_ANALYSIS_V3_SCHEMA = "guild.trace.analysis.v3";
var TRACE_EVENT_CLASSES = Object.freeze([
  "prompt",
  "dispatch",
  "request_started",
  "request_completed",
  "handoff",
  "phase",
  "obligation",
  "transfer",
  "knowledge",
  "retrieval",
  "loss"
]);
var TRACE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
var HASH_RE = /^sha256:[a-f0-9]{64}$/;
var TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|[+-](\d{2}):(\d{2}))$/;
var REL_PATH_RE = /^(?!\/)(?!.*(?:^|\/)\.{1,2}(?:\/|$))(?!.*[\\%\x00-\x1f])[^:]+$/u;
var own2 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
var isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var fail = (errs, at, msg) => {
  errs.push(`${at}: ${msg}`);
};
var cpLength = (s) => [...s].length;
function isRfc3339(v) {
  const m = TIME_RE.exec(v);
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const daysIn = [31, y % 4 === 0 && y % 100 !== 0 || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn[mo - 1] || h > 23 || mi > 59 || s > 59) return false;
  if (m[7] !== void 0 && (Number(m[7]) > 23 || Number(m[8]) > 59)) return false;
  return true;
}
var id = (v, at, e) => {
  if (typeof v !== "string" || !TRACE_ID_RE.test(v)) fail(e, at, "not an id");
};
var hash = (v, at, e) => {
  if (typeof v !== "string" || !HASH_RE.test(v)) fail(e, at, "not a sha256 hash");
};
var time = (v, at, e) => {
  if (typeof v !== "string" || !isRfc3339(v)) fail(e, at, "not a date-time");
};
var str = (v, at, e) => {
  if (typeof v !== "string" || cpLength(v) < 1 || cpLength(v) > 4096) fail(e, at, "not a bounded string");
};
var int0 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) fail(e, at, "not a non-negative integer");
};
var num0 = (v, at, e) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) fail(e, at, "not a non-negative number");
};
var bool = (v, at, e) => {
  if (typeof v !== "boolean") fail(e, at, "not a boolean");
};
var konst = (c) => (v, at, e) => {
  if (v !== c) fail(e, at, `must equal ${c}`);
};
var oneOf = (...vals) => (v, at, e) => {
  if (typeof v !== "string" || !vals.includes(v)) fail(e, at, `not one of ${vals.join("|")}`);
};
var nullable = (c) => (v, at, e) => {
  if (v !== null) c(v, at, e);
};
var relPath = (v, at, e) => {
  if (typeof v !== "string" || cpLength(v) < 1 || cpLength(v) > 1024 || !REL_PATH_RE.test(v)) fail(e, at, "not a contained relative path");
};
var array = (item, max) => (v, at, e) => {
  if (!Array.isArray(v)) return fail(e, at, "not an array");
  if (v.length > max) fail(e, at, `more than ${max} items`);
  for (let i = 0; i < v.length; i++) item(v[i], `${at}[${i}]`, e);
};
var object = (shape2) => (v, at, e) => {
  if (!isObj(v)) return fail(e, at, "not an object");
  for (const k of Object.keys(v)) if (!own2(shape2, k)) fail(e, `${at}.${k}`, "unknown field");
  for (const k of Object.keys(shape2)) {
    if (!own2(v, k)) fail(e, `${at}.${k}`, "required");
    else shape2[k](v[k], `${at}.${k}`, e);
  }
};
var evidence = object({
  source_id: id,
  path: relPath,
  sha256: hash,
  schema_version: str,
  observed_at: time,
  availability: oneOf("available", "expired", "redacted", "missing", "unsupported"),
  reason: nullable(str)
});
var coverage = object({
  eligible: nullable(int0),
  covered: int0,
  excluded: int0,
  missing: nullable(int0),
  state: oneOf("complete", "partial", "unavailable"),
  reason: nullable(str),
  exclusion_reasons: array(object({ code: id, count: int0 }), 100)
});
var lineage = object({
  source_id: id,
  run_id: id,
  execution_id: id,
  host_session_id: nullable(id),
  initiative_id: nullable(id),
  goal_id: nullable(id),
  logical_task_id: nullable(id),
  attempt_id: nullable(id),
  agent_instance_id: nullable(id),
  request_id: nullable(id)
});
var pins = object({ assignment: hash, definition: hash, configuration: hash, workflow: hash, policy: hash });
var interval = object({
  start: time,
  end: nullable(time),
  duration_ms: nullable(num0),
  clock: object({ domain: id, basis: oneOf("controller", "local_monotonic", "provider", "unknown"), comparable: bool, skew_bound_ms: nullable(num0) })
});
var usage = object({
  granularity: oneOf("leaf_request", "native_session"),
  observation_id: id,
  revision: int0,
  final: bool,
  accounting_identity: id,
  parent_accounting_identity: nullable(id),
  inclusion: oneOf("leaf_exclusive", "parent_inclusive", "session_cumulative"),
  input_inclusive: nullable(int0),
  output: nullable(int0),
  cache_read_subset: nullable(int0),
  cache_write_subset: nullable(int0),
  total: nullable(int0),
  cost_usd: nullable(num0),
  cost_basis: oneOf("measured", "derived_estimate", "native_estimate", "unavailable"),
  currency: konst("USD"),
  pricing_version: nullable(str),
  usage_semantics: oneOf("inclusive_input_cache_subset.v1", "provider_session_only.v1", "unknown"),
  coverage,
  native_baseline_usd: nullable(num0),
  native_cumulative_usd: nullable(num0)
});
var shape = object({
  schema_version: konst(TRACE_ANALYSIS_V3_SCHEMA),
  event_id: id,
  sequence: int0,
  event_class: oneOf(...TRACE_EVENT_CLASSES),
  at: time,
  lineage,
  operation_id: nullable(id),
  component_invocation_id: nullable(id),
  actor_id: id,
  pins,
  requested_model: nullable(str),
  observed_identity: object({ provider: nullable(str), model: nullable(str), status: oneOf("observed", "unavailable"), reason: nullable(str) }),
  usage: nullable(usage),
  payload_ref: nullable(evidence),
  prompt_hash: nullable(hash),
  redaction_version: str,
  capture: coverage,
  interval: nullable(interval)
});
var TRACE_V3_CHECKS = Object.freeze({ id, hash, time, str, int0, num0, bool, konst, oneOf, nullable, relPath, array, object, evidence, coverage, usage });

// src/domains/telemetry/capture/trace-capture-v3.ts
var TRACE_CAPTURE_LIMITS = Object.freeze({
  max_host_event_bytes: 256 * 1024,
  max_sidecar_bytes: 32 * 1024,
  max_trace_events: 1e5,
  max_json_depth: 16,
  lock_wait_ms: 2e3,
  stale_lock_ms: 3e4
});
var DISPATCH_CAPTURE_PATHS = Object.freeze(["agent", "cmux", "tmux", "remote", "task_cell", "stack_launch", "unknown"]);
var isObj2 = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
var SENSITIVE_KEY_SRC = "(?:[A-Za-z0-9]+[_-])*(?:password|passwd|passphrase|secret|api[_-]?key|apikey|token|authorization|credential|credentials|private[_-]?key|client[_-]?secret|cookie|reasoning|thinking|chain[_-]?of[_-]?thought|redacted[_-]?thinking|encrypted[_-]?reasoning)(?:[_-][A-Za-z0-9]+)*";
var CREDENTIAL_KEY_RE = new RegExp(`^${SENSITIVE_KEY_SRC}$`, "i");
var QUOTED_KEY_RE = new RegExp(`(["'])(${SENSITIVE_KEY_SRC})\\1\\s*:\\s*`, "gi");
var REDACTED_VALUE = '"[REDACTED]"';
var MAX_CONTENT_DEPTH = 64;
function valueEnd(s, i) {
  const c = s[i];
  if (c === '"' || c === "'") {
    for (let j2 = i + 1; j2 < s.length; j2++) {
      if (s[j2] === "\\") j2++;
      else if (s[j2] === c) return j2 + 1;
    }
    return s.length;
  }
  if (c === "{" || c === "[") {
    let depth = 0;
    let quote = null;
    for (let j2 = i; j2 < s.length; j2++) {
      const ch = s[j2];
      if (quote) {
        if (ch === "\\") j2++;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "{" || ch === "[") depth++;
      else if ((ch === "}" || ch === "]") && --depth === 0) return j2 + 1;
    }
    return s.length;
  }
  let j = i;
  while (j < s.length && !/[,}\]\s]/.test(s[j])) j++;
  return j;
}
var UNQUOTED_KEY_RE = new RegExp(`\\b(${SENSITIVE_KEY_SRC})\\s*[:=]\\s*(?=[{\\["'])`, "gi");
function redactQuotedKeys(s) {
  return redactValuesAfter(redactValuesAfter(s, QUOTED_KEY_RE), UNQUOTED_KEY_RE);
}
function redactValuesAfter(s, keyRe) {
  const re = new RegExp(keyRe.source, keyRe.flags);
  let out = "";
  let last = 0;
  let m;
  while (m = re.exec(s)) {
    const start = m.index + m[0].length;
    if (start >= s.length || s.startsWith(REDACTED_VALUE, start)) continue;
    const end = valueEnd(s, start);
    if (end === start) continue;
    out += s.slice(last, start) + REDACTED_VALUE;
    last = end;
    re.lastIndex = end;
  }
  return out + s.slice(last);
}
function bracketDepth(s) {
  let depth = 0;
  let max = 0;
  let quote = null;
  for (let j = 0; j < s.length; j++) {
    const ch = s[j];
    if (quote) {
      if (ch === "\\") j++;
      else if (ch === quote) quote = null;
    } else if (ch === '"') quote = ch;
    else if (ch === "{" || ch === "[") max = Math.max(max, ++depth);
    else if (ch === "}" || ch === "]") depth--;
  }
  return max;
}
function redactStructured(s, privateLiterals, level) {
  const t = s.trim();
  if (!(t.startsWith("{") || t.startsWith("[")) || bracketDepth(t) > MAX_CONTENT_DEPTH) return s;
  let doc;
  try {
    doc = JSON.parse(t);
  } catch {
    return s;
  }
  let changed = false;
  const walk = (v) => {
    if (typeof v === "string") {
      const x = scrubOnce(v, privateLiterals, level + 1);
      if (x !== v) changed = true;
      return x;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (!isObj2(v)) return v;
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      const key = scrubOnce(k, privateLiterals, MAX_SERIALIZED_LEVELS);
      if (key !== k) changed = true;
      if (CREDENTIAL_KEY_RE.test(k) && x !== "[REDACTED]" && x !== null) {
        changed = true;
        out[key] = "[REDACTED]";
      } else out[key] = walk(x);
    }
    return out;
  };
  const red = walk(doc);
  return changed ? JSON.stringify(red) : s;
}
var MAX_SERIALIZED_LEVELS = 3;
var PEM_PRIVATE_KEY_BLOCK_RE = /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)/gi;
var PEM_REDACTED = "<PEM-PRIVATE-KEY-REDACTED>";
var TooDeepToInspect = class extends Error {
};
var parsesAsJsonCompound = (s) => {
  const t = s.trim();
  if (!(t.startsWith("{") || t.startsWith("["))) return false;
  if (bracketDepth(t) > MAX_CONTENT_DEPTH) return true;
  try {
    return typeof JSON.parse(t) === "object";
  } catch {
    return false;
  }
};
var nextOpen = (s, from) => {
  const a = s.indexOf("{", from);
  const b = s.indexOf("[", from);
  return a === -1 ? b : b === -1 ? a : Math.min(a, b);
};
var MAX_EMBEDDED_FRAGMENTS = 1e3;
function containsJsonCompound(s) {
  if (parsesAsJsonCompound(s)) return true;
  let seen = 0;
  for (let i = nextOpen(s, 0); i !== -1; i = nextOpen(s, i + 1), seen++) {
    if (seen >= MAX_EMBEDDED_FRAGMENTS) return true;
    if (parsesAsJsonCompound(s.slice(i, valueEnd(s, i)))) return true;
  }
  return false;
}
function redactEmbeddedJson(s, privateLiterals, level) {
  let out = "";
  let last = 0;
  let seen = 0;
  for (let i = nextOpen(s, 0); i !== -1; i = nextOpen(s, i + 1)) {
    if (i < last) continue;
    if (seen >= MAX_EMBEDDED_FRAGMENTS) throw new TooDeepToInspect();
    const end = valueEnd(s, i);
    const seg = s.slice(i, end);
    seen++;
    const red = redactStructured(seg, privateLiterals, level);
    if (red !== seg) {
      out += s.slice(last, i) + red;
      last = end;
      i = end - 1;
    }
  }
  return out + s.slice(last);
}
function scrubOnce(s, privateLiterals, level = 0) {
  if (level >= MAX_SERIALIZED_LEVELS && containsJsonCompound(s)) throw new TooDeepToInspect();
  let out = s;
  if (level < MAX_SERIALIZED_LEVELS) {
    const t = s.trim();
    out = t.startsWith("{") || t.startsWith("[") ? redactStructured(s, privateLiterals, level) : s;
    if (out === s) out = redactEmbeddedJson(s, privateLiterals, level);
  }
  out = out.replace(PEM_PRIVATE_KEY_BLOCK_RE, PEM_REDACTED);
  out = redactQuotedKeys(out);
  out = redact(out).out;
  out = redactTokenShapes(out);
  out = redactKeyValueSecrets(out);
  out = redactHomeDirPaths(out);
  for (const lit of privateLiterals) if (lit.length > 0) out = out.split(lit).join("<PRIVATE-REDACTED>");
  return out;
}
function scrub(s, privateLiterals) {
  let cur = s;
  try {
    for (let i = 0; i < 4; i++) {
      const next = scrubOnce(cur, privateLiterals);
      if (next === cur) return cur;
      cur = next;
    }
  } catch (error) {
    if (error instanceof TooDeepToInspect) return null;
    throw error;
  }
  return null;
}
function traceStringIsUnsafe(s, privateLiterals) {
  try {
    return scrubOnce(s, privateLiterals) !== s;
  } catch (error) {
    if (error instanceof TooDeepToInspect) return true;
    throw error;
  }
}
var encodedBytes = (s) => Buffer.byteLength(JSON.stringify(s), "utf8") - 2;
function truncateUtf8(s, maxBytes) {
  if (encodedBytes(s) <= maxBytes) return s;
  let bytes = 0;
  let out = "";
  for (const ch of s) {
    const n = encodedBytes(ch);
    if (bytes + n > maxBytes) break;
    bytes += n;
    out += ch;
  }
  return out;
}
function cutLiteralPrefixTail(s, privateLiterals) {
  for (const lit of privateLiterals) {
    for (let k = lit.length - 1; k >= 4; k--) if (s.endsWith(lit.slice(0, k))) return s.slice(0, s.length - k);
  }
  return s;
}
function scrubPayload(raw, maxBytes, privateLiterals) {
  const original_bytes = Buffer.byteLength(raw, "utf8");
  if (bracketDepth(raw) > MAX_CONTENT_DEPTH) return null;
  let cur = scrub(raw, privateLiterals);
  if (cur === null) return null;
  const redacted = cur !== raw;
  let truncated = false;
  for (let i = 0; i < 3 && encodedBytes(cur) > maxBytes; i++) {
    truncated = true;
    const cut = cutLiteralPrefixTail(truncateUtf8(cur, maxBytes), privateLiterals);
    cur = scrub(cut, privateLiterals);
    if (cur === null) return null;
  }
  if (encodedBytes(cur) > maxBytes) return null;
  return { content: cur, truncated, redacted, original_bytes };
}
function scrubTraceText(raw, maxBytes, privateLiterals = []) {
  return scrubPayload(raw, maxBytes, privateLiterals);
}
var USAGE_FAMILY_BY_HOST = Object.freeze({
  claude: "anthropic_messages",
  codex: "openai_responses"
});

// src/domains/telemetry/trace/event-log-schema.ts
var TOOL_CALL_TOOL_VALUES = Object.freeze([
  "Read",
  "Write",
  "Edit",
  "Grep",
  "Glob",
  "Bash",
  "Agent",
  "Skill",
  "AskUserQuestion",
  "TaskCreate",
  "TaskUpdate",
  "TaskList",
  "WebFetch",
  "WebSearch",
  "NotebookEdit",
  "BashOutput",
  "KillShell"
]);
var HOOK_EVENT_NAMES = Object.freeze([
  "SessionStart",
  "SessionEnd",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "Notification",
  "Stop",
  "SubagentStop",
  "PreCompact",
  "TaskCreated",
  "TaskCompleted",
  "TeammateIdle"
]);
var EVENT_TYPES = sealSet([
  "phase_start",
  "phase_end",
  "specialist_dispatch",
  "specialist_receipt",
  "loop_round_start",
  "loop_round_end",
  "tool_call",
  "hook_event",
  "gate_decision",
  "assumption_logged",
  "escalation",
  "codex_review_round",
  "harvest_event",
  "redirect_event",
  "cas_event",
  "curator_event"
], "EVENT_TYPES");
function assertSafeRunId(id2) {
  if (!isSafeRunId(id2)) {
    throw new Error(`log-jsonl: invalid run_id ${JSON.stringify(id2)}`);
  }
}
function assertSafeLaneId(id2) {
  if (!isSafeLaneId(id2)) {
    throw new Error(`log-jsonl: invalid lane_id ${JSON.stringify(id2)}`);
  }
}
function validateEventIds(event) {
  assertSafeRunId(event.run_id);
  if ("lane_id" in event && event.lane_id !== void 0) {
    assertSafeLaneId(event.lane_id);
  }
}

// src/domains/telemetry/trace/event-log-writer.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");
var import_node_zlib = require("node:zlib");

// src/domains/telemetry/trace/trace-v2.ts
var fs23 = __toESM(require("fs"));
var path27 = __toESM(require("path"));
var crypto9 = __toESM(require("crypto"));
var TRACE_PAYLOAD_SCHEMA = "guild.trace_payload.v1";
var SIDECAR_MAX_BYTES2 = 16 * 1024;
function genSpanId(runId, eventType, ts, actorId) {
  const material = `${runId}|${eventType}|${ts}|${actorId || "main"}`;
  return crypto9.createHash("sha256").update(material).digest("hex").slice(0, 16);
}
function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : void 0;
}
function normalizeTokens(raw) {
  if (raw === null || typeof raw !== "object") return void 0;
  const r = raw;
  const out = {};
  const input = num(r["input"]) ?? num(r["input_tokens"]);
  const output = num(r["output"]) ?? num(r["output_tokens"]);
  const cached = num(r["cached"]) ?? num(r["cache_read_input_tokens"]) ?? num(r["cached_tokens"]);
  const cost = num(r["cost_usd"]) ?? num(r["cost"]);
  if (input !== void 0) out.input = input;
  if (output !== void 0) out.output = output;
  if (cached !== void 0) out.cached = cached;
  if (cost !== void 0) out.cost_usd = cost;
  return Object.keys(out).length > 0 ? out : void 0;
}
var LLM_CALL_EVENTS = /* @__PURE__ */ new Set([
  "SubagentStop",
  "loop_round_start",
  "loop_round_end",
  "codex_review_round",
  "specialist_dispatch",
  "specialist_receipt"
]);
function isLlmCallEvent(eventType) {
  return LLM_CALL_EVENTS.has(eventType);
}
function envStr(env, key) {
  const v = env[key];
  return typeof v === "string" && v.length > 0 ? v : void 0;
}
function resolveTraceV2Fields(opts) {
  const env = opts.env ?? processEnv();
  const out = {
    span_id: genSpanId(opts.runId, opts.eventType, opts.ts, opts.actorId)
  };
  const parent = envStr(env, "GUILD_PARENT_SPAN_ID");
  if (parent !== void 0) out.parent_span_id = parent;
  const tier = envStr(env, "GUILD_TIER");
  if (tier !== void 0) out.tier = tier;
  const model = envStr(env, "GUILD_MODEL") ?? opts.payloadModel;
  if (typeof model === "string" && model.length > 0) out.model = model;
  if (opts.tokens !== void 0) out.tokens = opts.tokens;
  const taskCellInstance = envStr(env, "GUILD_TASK_CELL_INSTANCE_ID");
  if (taskCellInstance !== void 0) out.task_cell_instance_id = taskCellInstance;
  if (typeof opts.payloadRef === "string" && opts.payloadRef.length > 0) {
    out.payload_ref = opts.payloadRef;
  }
  return out;
}
function pruneUndefined(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== void 0) out[k] = v;
  }
  return out;
}
function payloadSidecarPath(runDir2, evtId) {
  return path27.join(runDir2, "logs", "payloads", `${evtId}.json`);
}
function payloadRef(evtId) {
  return `logs/payloads/${evtId}.json`;
}
function redactDeep(value, redact2) {
  if (typeof value === "string") return redact2(value);
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, redact2));
  if (value !== null && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = redactDeep(v, redact2);
    }
    return out;
  }
  return value;
}
function writePayloadSidecar(runDir2, evtId, input, redact2) {
  try {
    const record = {
      schema_version: TRACE_PAYLOAD_SCHEMA,
      evt_id: evtId,
      span_id: input.spanId,
      run_id: input.runId,
      event: input.eventType,
      ts: input.ts,
      actor_id: input.actorId || "main",
      body: redactDeep(input.body, redact2)
    };
    if (input.parentSpanId !== void 0) record["parent_span_id"] = input.parentSpanId;
    let serialized = JSON.stringify(record);
    if (Buffer.byteLength(serialized, "utf8") > SIDECAR_MAX_BYTES2) {
      record["body"] = { truncated: true, reason: "sidecar exceeded SIDECAR_MAX_BYTES" };
      serialized = JSON.stringify(record);
    }
    const file = payloadSidecarPath(runDir2, evtId);
    guardRunWrite(file, () => {
      fs23.mkdirSync(path27.dirname(file), { recursive: true });
      fs23.writeFileSync(file, serialized + "\n", "utf8");
    });
    return payloadRef(evtId);
  } catch {
    return void 0;
  }
}

// src/domains/telemetry/trace/event-log-writer.ts
function liveLogPath2(runDir2) {
  return (0, import_node_path2.join)(runDir2, "logs", "v1.4-events.jsonl");
}
function archiveDir(runDir2) {
  return (0, import_node_path2.join)(runDir2, "logs", "archive");
}
function archivePath(runDir2, n) {
  return (0, import_node_path2.join)(archiveDir(runDir2), `v1.4-events.${n}.jsonl.gz`);
}
function lockPath(runDir2) {
  return stableLockPath(runDir2);
}
function sidecarPath(runDir2) {
  return (0, import_node_path2.join)(runDir2, "logs", "tool-call-pre.jsonl");
}
function laneFallbackPath(runDir2, laneId) {
  if (!isSafeLaneId(laneId)) {
    throw new Error(`log-jsonl: invalid lane_id ${JSON.stringify(laneId)}`);
  }
  return (0, import_node_path2.join)(runDir2, "logs", `lane-${laneId}-events.jsonl`);
}
function summaryPath(runDir2) {
  return (0, import_node_path2.join)(runDir2, "logs", "summary.md");
}
var ROTATION_THRESHOLD_BYTES = 10 * 1024 * 1024;
function appendEvent(runDir2, event, opts = {}) {
  validateEventIds(event);
  const cap = opts.fieldCap;
  const redacted = redactEventFields(event, cap);
  const withV2 = opts.traceV2 !== void 0 ? { ...redacted, ...pruneUndefined(opts.traceV2) } : redacted;
  const line = JSON.stringify(withV2) + "\n";
  if (opts.forceFallback || process.platform === "win32") {
    const laneId = opts.laneId ?? "global";
    const path31 = laneFallbackPath(runDir2, laneId);
    guardRunWrite(path31, () => {
      (0, import_node_fs2.mkdirSync)((0, import_node_path2.dirname)(path31), { recursive: true });
      const fd = (0, import_node_fs2.openSync)(path31, "a");
      try {
        (0, import_node_fs2.writeSync)(fd, line);
      } finally {
        (0, import_node_fs2.closeSync)(fd);
      }
    });
    return;
  }
  const live = liveLogPath2(runDir2);
  guardRunWrite(live, () => {
    (0, import_node_fs2.mkdirSync)((0, import_node_path2.dirname)(live), { recursive: true });
    const fd = (0, import_node_fs2.openSync)(live, "a");
    try {
      (0, import_node_fs2.writeSync)(fd, line);
    } finally {
      (0, import_node_fs2.closeSync)(fd);
    }
    maybeRotateLocked(runDir2, opts.rotationThresholdBytes ?? ROTATION_THRESHOLD_BYTES);
  });
}
function nextRotationIndex(runDir2) {
  const dir = archiveDir(runDir2);
  if (!(0, import_node_fs2.existsSync)(dir)) return 1;
  let max = 0;
  for (const entry of (0, import_node_fs2.readdirSync)(dir)) {
    const m = /^v1\.4-events\.(\d+)\.jsonl\.gz$/.exec(entry);
    if (m && m[1] !== void 0) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return max + 1;
}
function maybeRotateLocked(runDir2, thresholdBytes) {
  const live = liveLogPath2(runDir2);
  if (!(0, import_node_fs2.existsSync)(live)) return;
  const size = (0, import_node_fs2.statSync)(live).size;
  if (size < thresholdBytes) return;
  rotateLocked(runDir2);
}
function rotateLocked(runDir2) {
  guardRunWrite(liveLogPath2(runDir2), () => {
    const live = liveLogPath2(runDir2);
    const archive = archiveDir(runDir2);
    (0, import_node_fs2.mkdirSync)(archive, { recursive: true });
    const n = nextRotationIndex(runDir2);
    const stagingPath = (0, import_node_path2.join)(archive, `v1.4-events.${n}.jsonl`);
    const finalArchive = archivePath(runDir2, n);
    (0, import_node_fs2.renameSync)(live, stagingPath);
    const raw = (0, import_node_fs2.readFileSync)(stagingPath);
    const gzipped = (0, import_node_zlib.gzipSync)(raw);
    (0, import_node_fs2.writeFileSync)(finalArchive, gzipped);
    (0, import_node_fs2.unlinkSync)(stagingPath);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const fd = (0, import_node_fs2.openSync)(live, "wx");
        (0, import_node_fs2.closeSync)(fd);
        return;
      } catch (err) {
        const code = err?.code;
        if (code !== "EEXIST") throw err;
        try {
          (0, import_node_fs2.unlinkSync)(live);
        } catch {
        }
      }
    }
    throw new Error(
      `log-jsonl: failed to recreate live log at ${live} with O_EXCL after 5 retries`
    );
  });
}
function rotate(runDir2) {
  withStableLock(runDir2, () => {
    if (!(0, import_node_fs2.existsSync)(liveLogPath2(runDir2))) return;
    rotateLocked(runDir2);
  });
}
function snapshotLiveLog(runDir2) {
  const live = liveLogPath2(runDir2);
  if (!(0, import_node_fs2.existsSync)((0, import_node_path2.dirname)(live))) return "";
  return withStableLock(runDir2, () => {
    if (!(0, import_node_fs2.existsSync)(live)) return "";
    return (0, import_node_fs2.readFileSync)(live, "utf8");
  });
}
function listArchives(runDir2) {
  const dir = archiveDir(runDir2);
  if (!(0, import_node_fs2.existsSync)(dir)) return [];
  const entries = [];
  for (const entry of (0, import_node_fs2.readdirSync)(dir)) {
    const m = /^v1\.4-events\.(\d+)\.jsonl\.gz$/.exec(entry);
    if (m && m[1] !== void 0) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n)) entries.push({ n, path: (0, import_node_path2.join)(dir, entry) });
    }
  }
  entries.sort((a, b) => a.n - b.n);
  return entries.map((e) => e.path);
}
async function readArchive(path31) {
  const chunks = [];
  const src = (0, import_node_fs2.createReadStream)(path31);
  const gunzip = (0, import_node_zlib.createGunzip)();
  src.pipe(gunzip);
  for await (const chunk of gunzip) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function readAllEvents(runDir2, optsOrLegacyOnSkip) {
  let opts = {};
  if (typeof optsOrLegacyOnSkip === "function") {
    opts = {
      onSkip: optsOrLegacyOnSkip
    };
  } else if (optsOrLegacyOnSkip !== void 0) {
    opts = optsOrLegacyOnSkip;
  }
  const out = [];
  for (const archive of listArchives(runDir2)) {
    const text = await readArchive(archive);
    appendParsedLines(text, archive, out, opts);
  }
  const liveText = snapshotLiveLog(runDir2);
  appendParsedLines(liveText, liveLogPath2(runDir2), out, opts);
  const logsDir = (0, import_node_path2.dirname)(liveLogPath2(runDir2));
  if ((0, import_node_fs2.existsSync)(logsDir)) {
    for (const entry of (0, import_node_fs2.readdirSync)(logsDir).sort()) {
      const m = /^lane-.+-events\.jsonl$/.exec(entry);
      if (!m) continue;
      const text = (0, import_node_fs2.readFileSync)((0, import_node_path2.join)(logsDir, entry), "utf8");
      appendParsedLines(text, (0, import_node_path2.join)(logsDir, entry), out, opts);
    }
  }
  return out;
}
function appendParsedLines(text, source, out, opts) {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw === void 0 || raw.length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      opts.onSkip?.({
        source,
        line: i + 1,
        streamIndex: out.length,
        raw,
        reason: `JSON.parse failed: ${err instanceof Error ? err.message : String(err)}`
      });
      continue;
    }
    if (typeof parsed !== "object" || parsed === null || typeof parsed.event !== "string" || !EVENT_TYPES.has(parsed.event)) {
      opts.onSkip?.({
        source,
        line: i + 1,
        streamIndex: out.length,
        raw,
        reason: "unknown or missing event type"
      });
      continue;
    }
    if (opts.validate) {
      const result2 = opts.validate(parsed);
      if (!result2.ok) {
        const reason = "reason" in result2 ? result2.reason : "unknown";
        opts.onSkip?.({
          source,
          line: i + 1,
          streamIndex: out.length,
          raw,
          reason: `schema validation failed: ${reason}`
        });
        continue;
      }
    }
    out.push(parsed);
  }
}
function lockfileInode(runDir2) {
  const path31 = lockPath(runDir2);
  if (!(0, import_node_fs2.existsSync)(path31)) return null;
  return (0, import_node_fs2.statSync)(path31).ino;
}
function lockfileSize(runDir2) {
  const path31 = lockPath(runDir2);
  return (0, import_node_fs2.statSync)(path31).size;
}

// src/domains/telemetry/trace/event-log-sidecar.ts
var crypto10 = __toESM(require("node:crypto"));
var import_node_fs3 = require("node:fs");
var import_node_path3 = require("node:path");
var SIDECAR_MAX_BYTES3 = 1024 * 1024;
function validateSidecarEntry(entry) {
  assertSafeRunId(entry.run_id);
  if (entry.lane_id !== void 0) assertSafeLaneId(entry.lane_id);
}
function capSidecarText(existing, incomingLine, maxBytes) {
  if (!Number.isInteger(maxBytes) || maxBytes <= 0) {
    throw new Error(`log-jsonl: sidecar maxBytes must be positive; got ${maxBytes}`);
  }
  const combined = existing + incomingLine;
  if (Buffer.byteLength(combined, "utf8") <= maxBytes) return combined;
  const lines = combined.split("\n").filter((line) => line.length > 0);
  const kept = [];
  let total = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line === void 0) continue;
    const bytes = Buffer.byteLength(line + "\n", "utf8");
    if (kept.length > 0 && total + bytes > maxBytes) break;
    if (bytes > maxBytes) {
      return "";
    }
    kept.unshift(line);
    total += bytes;
  }
  return kept.length === 0 ? "" : kept.join("\n") + "\n";
}
function sidecarKeyMatches(entry, key) {
  if (entry.run_id !== key.run_id) return false;
  if (entry.tool !== key.tool) return false;
  if ((entry.lane_id ?? void 0) !== (key.lane_id ?? void 0)) return false;
  if (key.post_ts !== void 0) {
    const preMs = Date.parse(entry.ts_pre);
    const postMs = Date.parse(key.post_ts);
    if (Number.isFinite(preMs) && Number.isFinite(postMs) && preMs >= postMs) {
      return false;
    }
  }
  return true;
}
var RENAME_RETRY_CODES = /* @__PURE__ */ new Set(["EPERM", "EACCES", "EBUSY"]);
var renameWait = new Int32Array(new SharedArrayBuffer(4));
function renameIntoPlace(tmp, path31) {
  for (let attempt = 0; ; attempt++) {
    try {
      (0, import_node_fs3.renameSync)(tmp, path31);
      return;
    } catch (err) {
      const code = err.code ?? "";
      if (attempt >= 20 || !RENAME_RETRY_CODES.has(code)) throw err;
      Atomics.wait(renameWait, 0, 0, 10);
    }
  }
}
function mutateSidecar(runDir2, mutate, faults = {}) {
  const path31 = sidecarPath(runDir2);
  return guardRunWrite(path31, () => {
    (0, import_node_fs3.mkdirSync)((0, import_node_path3.dirname)(path31), { recursive: true });
    const text = (0, import_node_fs3.existsSync)(path31) ? (0, import_node_fs3.readFileSync)(path31, "utf8") : "";
    const { next, result: result2 } = mutate(text);
    if (next === null) return result2;
    const tmp = `${path31}.${process.pid}.${crypto10.randomBytes(6).toString("hex")}.tmp`;
    const fd = (0, import_node_fs3.openSync)(tmp, "wx", 384);
    try {
      (0, import_node_fs3.writeSync)(fd, next);
    } finally {
      (0, import_node_fs3.closeSync)(fd);
    }
    try {
      faults.beforeRename?.();
      renameIntoPlace(tmp, path31);
    } catch (err) {
      try {
        (0, import_node_fs3.unlinkSync)(tmp);
      } catch {
      }
      throw err;
    }
    faults.afterRename?.();
    return result2;
  });
}
function appendSidecarPre(runDir2, entry, opts = {}) {
  validateSidecarEntry(entry);
  const redacted = redactEventFields(entry, opts.fieldCap);
  const line = JSON.stringify(redacted) + "\n";
  const maxBytes = opts.maxBytes ?? SIDECAR_MAX_BYTES3;
  mutateSidecar(runDir2, (existing) => ({ next: capSidecarText(existing, line, maxBytes), result: void 0 }), opts.faults);
}
function consumeSidecarPre(runDir2, matchOrCallId, faults = {}) {
  const path31 = sidecarPath(runDir2);
  if (!(0, import_node_fs3.existsSync)(path31)) return null;
  const apply = (text) => {
    const lines = text.split("\n");
    const parsedLines = [];
    for (const raw of lines) {
      if (raw.length === 0) continue;
      try {
        parsedLines.push({ raw, parsed: JSON.parse(raw) });
      } catch {
        parsedLines.push({ raw, parsed: null });
      }
    }
    let pickIdx = -1;
    let pickTs = Number.POSITIVE_INFINITY;
    for (let i = 0; i < parsedLines.length; i++) {
      const p = parsedLines[i];
      if (!p || p.parsed === null) continue;
      const eligible = typeof matchOrCallId === "string" ? p.parsed.call_id === matchOrCallId : sidecarKeyMatches(p.parsed, matchOrCallId);
      if (!eligible) continue;
      const ts = Date.parse(p.parsed.ts_pre);
      const tsForSort = Number.isFinite(ts) ? ts : Number.POSITIVE_INFINITY;
      if (tsForSort < pickTs) {
        pickTs = tsForSort;
        pickIdx = i;
      }
    }
    let match = null;
    const remainingLines = [];
    for (let i = 0; i < parsedLines.length; i++) {
      const p = parsedLines[i];
      if (!p) continue;
      if (i === pickIdx && p.parsed !== null) {
        match = p.parsed;
        continue;
      }
      remainingLines.push(p.raw);
    }
    const rest = remainingLines.length === 0 ? "" : remainingLines.join("\n") + "\n";
    return { match, rest };
  };
  return mutateSidecar(runDir2, (text) => {
    const { match, rest } = apply(text);
    return { next: match === null ? null : rest, result: match };
  }, faults);
}
function buildToolCallFromPair(pre, post) {
  const tsPostMs = Date.parse(post.ts_post);
  const tsPreMs = Date.parse(pre.ts_pre);
  const latency = Number.isFinite(tsPostMs) && Number.isFinite(tsPreMs) ? Math.max(0, tsPostMs - tsPreMs) : 0;
  const out = {
    ts: post.ts_post,
    event: "tool_call",
    run_id: post.run_id,
    tool: pre.tool,
    command_redacted: pre.command_redacted,
    status: post.status,
    latency_ms: latency,
    result_excerpt_redacted: post.result_excerpt_redacted
  };
  if (pre.lane_id !== void 0) out.lane_id = pre.lane_id;
  if (post.tokens_in !== void 0) out.tokens_in = post.tokens_in;
  if (post.tokens_out !== void 0) out.tokens_out = post.tokens_out;
  return out;
}
var ORPHAN_RESULT_EXCERPT = "<orphaned \u2014 pre/post pairing failed>";
var ORPHAN_LATENCY_MS = -1;
function buildOrphanedToolCall(pre) {
  const out = {
    ts: pre.ts_pre,
    event: "tool_call",
    run_id: pre.run_id,
    tool: pre.tool,
    command_redacted: pre.command_redacted,
    status: "err",
    latency_ms: ORPHAN_LATENCY_MS,
    result_excerpt_redacted: ORPHAN_RESULT_EXCERPT
  };
  if (pre.lane_id !== void 0) out.lane_id = pre.lane_id;
  return out;
}
function buildToolCallFromPostOnly(opts) {
  const out = {
    ts: opts.ts_post,
    event: "tool_call",
    run_id: opts.run_id,
    tool: opts.tool,
    command_redacted: "",
    status: "ok",
    latency_ms: typeof opts.latency_ms_override === "number" ? opts.latency_ms_override : 0,
    result_excerpt_redacted: opts.result_excerpt_redacted
  };
  if (opts.lane_id !== void 0) out.lane_id = opts.lane_id;
  if (opts.tokens_in !== void 0) out.tokens_in = opts.tokens_in;
  if (opts.tokens_out !== void 0) out.tokens_out = opts.tokens_out;
  return out;
}
function sweepOrphanedSidecar(runDir2, nowMs = Date.now(), maxAgeMs = 5 * 60 * 1e3) {
  return sweepOrphanedSidecarFull(runDir2, nowMs, maxAgeMs).orphans;
}
function sweepOrphanedSidecarFull(runDir2, nowMs = Date.now(), maxAgeMs = 5 * 60 * 1e3, faults = {}) {
  const path31 = sidecarPath(runDir2);
  if (!(0, import_node_fs3.existsSync)(path31)) return { orphans: [], events: [] };
  const apply = (text) => {
    const lines = text.split("\n");
    const orphans2 = [];
    const kept = [];
    for (const raw of lines) {
      if (raw.length === 0) continue;
      try {
        const parsed = JSON.parse(raw);
        const tsMs = Date.parse(parsed.ts_pre);
        if (Number.isFinite(tsMs) && nowMs - tsMs > maxAgeMs) {
          orphans2.push(parsed);
          continue;
        }
        kept.push(raw);
      } catch {
        continue;
      }
    }
    const rest = kept.length === 0 ? "" : kept.join("\n") + "\n";
    return { orphans: orphans2, rest };
  };
  const orphans = mutateSidecar(runDir2, (text) => {
    const out = apply(text);
    return { next: out.rest === text ? null : out.rest, result: out.orphans };
  }, faults);
  const events = orphans.map(buildOrphanedToolCall);
  return { orphans, events };
}

// src/domains/telemetry/trace/run-events.ts
var fs24 = __toESM(require("fs"));
var path28 = __toESM(require("path"));
var CANONICAL_EVENTS_RELPATH = path28.join("logs", "v1.4-events.jsonl");
var LEGACY_EVENTS_RELPATH = "events.ndjson";
function resolveRunEventsFile(runDir2) {
  const canonical = path28.join(runDir2, CANONICAL_EVENTS_RELPATH);
  const legacy = path28.join(runDir2, LEGACY_EVENTS_RELPATH);
  if (fs24.existsSync(canonical)) return { filePath: canonical, source: "canonical" };
  if (fs24.existsSync(legacy)) return { filePath: legacy, source: "legacy" };
  return { filePath: canonical, source: "none" };
}
function parseRunEventsJsonl(filePath) {
  let content;
  try {
    content = fs24.readFileSync(filePath, "utf8");
  } catch {
    return { events: [], parseErrors: 0 };
  }
  const events = [];
  let parseErrors = 0;
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      events.push(JSON.parse(trimmed));
    } catch {
      parseErrors++;
    }
  }
  return { events, parseErrors };
}
function loadRunEvents(runDir2) {
  const { filePath, source } = resolveRunEventsFile(runDir2);
  if (source === "none") {
    return { events: [], source, filePath, parseErrors: 0 };
  }
  const { events, parseErrors } = parseRunEventsJsonl(filePath);
  return { events, source, filePath, parseErrors };
}

// src/domains/telemetry/capture/emit-readback-degradation.ts
var fs25 = __toESM(require("node:fs"));
var path29 = __toESM(require("node:path"));
var READBACK_DEGRADATION_SCHEMA = "guild.degradation_event.v1";
var READBACK_DEGRADATION_EVENT = "task_run_readback_failed";
function emitReadbackDegradation(cwd, runId, taskId, specialist, out = (msg) => process.stderr.write(msg)) {
  const at = (/* @__PURE__ */ new Date()).toISOString();
  const message = `routing ${taskId}/${specialist} from in-memory capability_requirements (equals written value \u2014 benign, but readback missed)`;
  try {
    out(
      `[W2-A2] task_run_readback_failed: ${message}
`
    );
  } catch {
  }
  const runDir2 = path29.join(durableGuildDir(cwd), "runs", runId);
  try {
    const eventsLog = path29.join(runDir2, "logs", "v1.4-events.jsonl");
    const record = {
      schema_version: READBACK_DEGRADATION_SCHEMA,
      event_name: READBACK_DEGRADATION_EVENT,
      run_id: runId,
      task_id: taskId,
      specialist,
      message,
      at
    };
    guardRunWrite(eventsLog, () => {
      fs25.mkdirSync(path29.dirname(eventsLog), { recursive: true });
      fs25.appendFileSync(eventsLog, JSON.stringify(record) + "\n", "utf8");
    });
  } catch {
  }
  try {
    emitTraceEvent(
      makeDegradationEvent({
        ts: at,
        run_id: runId,
        lane_id: envVar("GUILD_LANE_ID") ?? "",
        surface: "dispatch",
        reason: `task_run readback failed for ${taskId}/${specialist} \u2014 in-memory fallback used`,
        attempted: "task_run file readback (readTaskRunCapReqs)",
        fallback: "in-memory capability_requirements (benign \u2014 equals written value)",
        severity: "warn"
      }),
      runDir2
    );
  } catch {
  }
}

// src/domains/telemetry/capture/lane-attribution.ts
var UNATTRIBUTED_WORKER_LANE_ID = "unattributed-worker";
function isWorkerInvocation(env = processEnv()) {
  const laneId = env["GUILD_LANE_ID"];
  const taskId = env["GUILD_TASK_ID"];
  return typeof laneId === "string" && laneId.length > 0 || typeof taskId === "string" && taskId.length > 0;
}
function resolveLaneAttribution(env = processEnv()) {
  for (const candidate of [env["GUILD_LANE_ID"], env["GUILD_TASK_ID"]]) {
    if (typeof candidate === "string" && candidate.length > 0 && isSafeLaneId(candidate)) {
      return candidate;
    }
  }
  return isWorkerInvocation(env) ? UNATTRIBUTED_WORKER_LANE_ID : void 0;
}

// src/domains/telemetry/capture/emit-remote-orphan.ts
var fs26 = __toESM(require("node:fs"));
var path30 = __toESM(require("node:path"));
var REMOTE_ORPHAN_SCHEMA = "guild.degradation_event.v1";
var REMOTE_ORPHAN_EVENT = "remote_lane_orphaned";
var REMOTE_ORPHAN_SINK_RELPATH = "logs/remote-orphans.jsonl";
function emitRemoteOrphan(cwd, runId, message, out = (msg) => process.stderr.write(msg)) {
  const at = (/* @__PURE__ */ new Date()).toISOString();
  try {
    out(`${message}
`);
  } catch {
  }
  const runDir2 = path30.join(durableGuildDir(cwd), "runs", runId);
  try {
    const sink = path30.join(runDir2, REMOTE_ORPHAN_SINK_RELPATH);
    const record = {
      schema_version: REMOTE_ORPHAN_SCHEMA,
      event_name: REMOTE_ORPHAN_EVENT,
      run_id: runId,
      message,
      at
    };
    guardRunWrite(sink, () => {
      fs26.mkdirSync(path30.dirname(sink), { recursive: true });
      fs26.appendFileSync(sink, JSON.stringify(record) + "\n", "utf8");
    });
  } catch {
  }
  try {
    emitTraceEvent(
      makeDegradationEvent({
        ts: at,
        run_id: runId,
        lane_id: envVar("GUILD_LANE_ID") ?? "",
        surface: "dispatch",
        reason: `remote lane orphaned after spawn-fail rollback: ${message}`,
        attempted: "remote pane teardown (tmux kill-session + has-session verify)",
        fallback: `orphan recorded (${REMOTE_ORPHAN_SINK_RELPATH}) for manual cleanup \u2014 no live lane silently dropped`,
        severity: "warn"
      }),
      runDir2
    );
  } catch {
  }
}

// src/domains/telemetry/index.ts
var MODULE_PUBLIC_API_VERSION = "guild.module.public-api.v1";
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ANALYSIS_EVENT_CLASSES,
  DEBUG_BUNDLE_SECTION_KINDS,
  EVENT_LOG_SIDECAR_MAX_BYTES,
  EVENT_TYPES,
  GUILD_TRACE_SCHEMA_VERSIONS,
  HOOK_EVENT_NAMES,
  JOURNAL_LOCK_MAX_ATTEMPTS,
  JOURNAL_LOCK_WAIT_MS,
  JournalAuthorityDetachedError,
  JournalIdentityError,
  LANE_ID_RE,
  MH06_OWNER_KEY,
  MH06_PACKET_SCHEMA,
  MH06_PRODUCTION_JOURNAL,
  MH06_REFUSAL_CONTROLS,
  MH06_SCENARIOS,
  MH06_SCENARIO_IDS,
  MODULE_PUBLIC_API_VERSION,
  OBSERVATION_STATES,
  ORPHAN_LATENCY_MS,
  ORPHAN_RESULT_EXCERPT,
  RECEIPT_CONTRACT_VERSION,
  RECEIPT_DISPOSITIONS,
  RECEIPT_EVENT_NAMES,
  RECEIPT_OUTCOME_TYPES,
  REMOTE_ORPHAN_EVENT,
  REMOTE_ORPHAN_SCHEMA,
  REMOTE_ORPHAN_SINK_RELPATH,
  ROTATION_THRESHOLD_BYTES,
  RUN_ID_RE,
  TASK_CELL_LIFECYCLE_EVENTS,
  TASK_CELL_LIFECYCLE_EVENT_SCHEMA,
  TASK_CELL_USAGE_SCHEMA,
  TOOL_CALL_TOOL_VALUES,
  TRACE_PAYLOAD_SCHEMA,
  TRACE_V2_SIDECAR_MAX_BYTES,
  acquireJournalAuthority,
  acquireJournalLock,
  analyzeReceiptRecords,
  analyzeRun,
  appendEvent,
  appendReceipt,
  appendSidecarPre,
  appendTaskCellLifecycleEvent,
  archiveDir,
  archivePath,
  assertSafeLaneId,
  assertSafeRunId,
  buildDebugBundle,
  buildOrphanedToolCall,
  buildToolCallFromPair,
  buildToolCallFromPostOnly,
  canonicalJournalPath,
  checkpointsIdentical,
  collapseSpanTwins,
  compareCheckpointToJournal,
  compareRuns,
  consumeSidecarPre,
  decideRecommendation,
  defaultJournalIo,
  emitReadbackDegradation,
  emitRemoteOrphan,
  emitTraceEvent,
  evaluateReceiptJournalConformance,
  filesystemEvidenceResolver,
  genSpanId,
  highestSequenceRecord,
  importTaskCellUsageFromTrace,
  inspectAnalysisArtifact,
  isLlmCallEvent,
  isRunSinkDirty,
  isSafeLaneId,
  isSafeRunId,
  isValidCheckpointShape,
  isValidReceiptRecordShape,
  isWorkerInvocation,
  journalIdentityDrift,
  journalLockPath,
  laneFallbackPath,
  listArchives,
  liveLogPath,
  loadOrAnalyzeRun,
  loadRunEvents,
  loadRunSinks,
  loadRunSinksThroughChain,
  lockPath,
  lockfileInode,
  lockfileSize,
  makeAnalysisTraceEvent,
  makeConfigResolutionEvent,
  makeDegradationEvent,
  makeDispatchEvent,
  makeModelInspectionEvent,
  makeRecallDecisionEvent,
  makeRecallEvent,
  makeReceiptInput,
  makeSecurityDecisionEvent,
  nextRotationIndex,
  normalizeTokens,
  payloadSidecarPath,
  pruneUndefined,
  readAllEvents,
  readArchive,
  readCheckpoint,
  readCheckpointState,
  readTaskCellLifecycleEvents,
  reconcileReceiptJournal,
  recordTaskCellUsage,
  releaseJournalLock,
  renderSinkAuditSection,
  repairTornTail,
  resolveComparisonTarget,
  resolveJournalIdentity,
  resolveLaneAttribution,
  resolveTraceV2Fields,
  rotate,
  routeRecommendation,
  scanReceiptJournal,
  scrubTraceText,
  sealReceiptRecord,
  sidecarPath,
  sinkAuditFrontmatterLines,
  sinkAuditReflectionHint,
  snapshotLiveLog,
  summarizeTaskCellTelemetry,
  summaryPath,
  sweepOrphanedSidecar,
  sweepOrphanedSidecarFull,
  toolActionSignature,
  toolDenialSignature,
  traceStringIsUnsafe,
  updateRecommendationStatus,
  validateAnalysisTraceEvent,
  validateConfigResolutionEvent,
  validateDegradationEvent,
  validateDispatchEvent,
  validateEventIds,
  validateGuildTraceEvent,
  validateModelInspectionEvent,
  validateRecallDecisionEvent,
  validateRecallEvent,
  validateSecurityDecisionEvent,
  verifyReceiptRecord,
  withRecommendationLock,
  writePayloadSidecar,
  writeRunAnalysis,
  writeRunComparison
});

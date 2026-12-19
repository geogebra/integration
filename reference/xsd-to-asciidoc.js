#!/usr/bin/env node

/**
 * XSD to AsciiDoc converter
 * 
 * This script parses XML Schema (XSD) files and generates AsciiDoc documentation.
 * It converts global elements and types into AsciiDoc format suitable for reference documentation.
 * 
 * Usage:
 *   node xsd-to-asciidoc.js <input.xsd> [<output.adoc>]
 * 
 * If output file is not specified, writes to stdout.
 */

const fs = require('fs');
const path = require('path');
const xml2js = require('xml2js');

class XsdToAsciidoc {
  constructor(sourceFile = 'common.xsd') {
    this.output = [];
    this.elements = new Map(); // Maps element name to { element, sourceFile }
    this.types = new Map();    // Maps type name to { type, sourceFile }
    this.simpleTypes = new Map(); // Maps simple type name to { type, sourceFile }
    this.schemaObj = null;
    this.sourceFile = sourceFile; // Track which XSD file we're processing
  }

  async parseXsd(xsdPath) {
    const content = fs.readFileSync(xsdPath, 'utf8');
    const parser = new xml2js.Parser({
      explicitArray: true,
      mergeAttrs: false,
      charkey: 'text',
      ignoreAttrs: false
    });
    
    const parsed = await parser.parseStringPromise(content);
    this.schemaObj = parsed['xs:schema'];
    this.xsdDir = path.dirname(xsdPath);
    this.sourceFile = path.basename(xsdPath);
    
    // Load included schemas FIRST (before collecting current schema definitions)
    if (this.schemaObj['xs:include']) {
      for (const inc of this.schemaObj['xs:include']) {
        const $ = inc.$ || {};
        if ($.schemaLocation) {
          await this.loadIncludedSchemaAsync($.schemaLocation);
        }
      }
    }
  }

  async loadIncludedSchemaAsync(schemaLocation) {
    try {
      const includePath = path.join(this.xsdDir, schemaLocation);
      if (!fs.existsSync(includePath)) return;
      
      const content = fs.readFileSync(includePath, 'utf8');
      const parser = new xml2js.Parser({
        explicitArray: true,
        mergeAttrs: false,
        charkey: 'text',
        ignoreAttrs: false
      });
      
      const parsed = await parser.parseStringPromise(content);
      const schema = parsed['xs:schema'];
      const includedSourceFile = path.basename(includePath);
      
      // Collect elements from included schema
      if (schema && schema['xs:element']) {
        schema['xs:element'].forEach(elem => {
          const name = elem.$ ? elem.$.name : elem.name;
          if (name && !this.elements.has(name)) {
            this.elements.set(name, { element: elem, sourceFile: includedSourceFile });
          }
        });
      }

      // Collect complex types from included schema
      if (schema && schema['xs:complexType']) {
        schema['xs:complexType'].forEach(type => {
          const name = type.$ ? type.$.name : type.name;
          if (name && !this.types.has(name)) {
            this.types.set(name, { type: type, sourceFile: includedSourceFile });
          }
        });
      }

      // Collect simple types from included schema
      if (schema && schema['xs:simpleType']) {
        schema['xs:simpleType'].forEach(type => {
          const name = type.$ ? type.$.name : type.name;
          if (name && !this.simpleTypes.has(name)) {
            this.simpleTypes.set(name, { type: type, sourceFile: includedSourceFile });
          }
        });
      }
    } catch (err) {
      // Skip if include fails
    }
  }

  generate() {
    this.generateHeader();
    this.collectDefinitionsSync();
    if (this.elements.size > 0 || this.types.size > 0 || this.simpleTypes.size > 0) {
      this.generateGlobalDeclarations();
      this.generateTypeDefinitions();
    }
    return this.output.join('\n');
  }

  generateHeader() {
    this.output.push('= Common XML tags and types');
    this.output.push('');
    this.output.push('Following document was generated from XSD schema by xsd-to-asciidoc tool.');
    this.output.push('It contains definitions of tags and types used in GeoGebra XML files.');
    this.output.push('For a brief introduction see');
    this.output.push('xref:XML.adoc[XML reference].');
    this.output.push('');
    this.output.push(':toc:');
    this.output.push('');
  }

  collectDefinitionsSync() {
    if (!this.schemaObj) return;

    // Collect elements from this schema (only if not already from included schemas)
    if (this.schemaObj['xs:element']) {
      this.schemaObj['xs:element'].forEach(elem => {
        const name = elem.$ ? elem.$.name : elem.name;
        if (name) {
          // Always add/overwrite with current schema's definition (it takes precedence)
          this.elements.set(name, { element: elem, sourceFile: this.sourceFile });
        }
      });
    }

    // Collect complex types from this schema
    if (this.schemaObj['xs:complexType']) {
      this.schemaObj['xs:complexType'].forEach(type => {
        const name = type.$ ? type.$.name : type.name;
        if (name) {
          // Always add/overwrite with current schema's definition (it takes precedence)
          this.types.set(name, { type: type, sourceFile: this.sourceFile });
        }
      });
    }

    // Collect simple types from this schema
    if (this.schemaObj['xs:simpleType']) {
      this.schemaObj['xs:simpleType'].forEach(type => {
        const name = type.$ ? type.$.name : type.name;
        if (name) {
          // Always add/overwrite with current schema's definition (it takes precedence)
          this.simpleTypes.set(name, { type: type, sourceFile: this.sourceFile });
        }
      });
    }
  }

  generateGlobalDeclarations() {
    // Filter elements that are defined in the current source file only
    const localElements = Array.from(this.elements.entries())
      .filter(([_, data]) => data.sourceFile === this.sourceFile);
    
    if (localElements.size === 0 && localElements.length === 0) return;

    this.output.push('== Global Declarations');
    this.output.push('');

    // Generate elements in a reasonable order
    const sortedElements = localElements
      .sort((a, b) => a[0].localeCompare(b[0]));
    
    sortedElements.forEach(([name, data]) => {
      this.generateElement(name, data.element);
    });
  }

  generateElement(name, element) {
    this.output.push(`=== Element: ${name}`);
    this.output.push('');
    this.output.push('XML Instance Representation');
    this.output.push('');
    this.output.push(`[[Element:_${name}_xibox]]`);
    this.output.push(`<${name}`);

    // Check if has children
    const complexType = element['xs:complexType'];
    
    // Add attributes - either direct or from complexType
    let hasAttrs = false;
    if (element['xs:attribute']) {
      this.generateAttributeList(element['xs:attribute'], true);
      hasAttrs = true;
    }
    if (complexType && complexType[0] && complexType[0]['xs:attribute']) {
      this.generateAttributeList(complexType[0]['xs:attribute'], !hasAttrs);
    }

    this.output.push('>');
    
    if (complexType) {
      this.generateComplexTypeContent(complexType[0], 0);
    }
    
    this.output.push(`</${name}>`);
    this.output.push('');
  }

  generateAttributeList(attrs, isFirst = false) {
    attrs.forEach((attr, index) => {
      const $ = attr.$;
      if (!$) return;
      
      const use = $.use === 'required' ? '[1]' : '[0..1]';
      const type = this.getTypeReference($.type);
      
      // Add blank line before first attribute if not already present
      if (index === 0 && isFirst) {
        this.output.push('');
      }
      
      this.output.push(`${$.name}="${type} ${use}"`);
      
      // Add blank line after each attribute except the last
      if (index < attrs.length - 1) {
        this.output.push('');
      }
    });
  }

  generateComplexTypeContent(complexType) {
    if (!complexType) return;

    // Handle sequence
    if (complexType['xs:sequence']) {
      complexType['xs:sequence'].forEach(seq => {
        this.generateSequenceContent(seq);
      });
    }

    // Handle choice
    if (complexType['xs:choice']) {
      complexType['xs:choice'].forEach(choice => {
        this.generateChoiceContent(choice);
      });
    }

    // Handle simple content
    if (complexType['xs:simpleContent']) {
      complexType['xs:simpleContent'].forEach(sc => {
        if (sc['xs:extension']) {
          sc['xs:extension'].forEach(ext => {
            if (ext['xs:attribute']) {
              this.generateAttributeList(ext['xs:attribute']);
            }
          });
        }
      });
    }
  }

  generateSequenceContent(sequence) {
    if (!sequence) return;

    const minOccurs = sequence.$ ? (sequence.$.minOccurs || '1') : '1';
    const maxOccurs = sequence.$ ? (sequence.$.maxOccurs || '1') : '1';

    // Check if this sequence has nested choice
    if (sequence['xs:choice'] && sequence['xs:choice'].length > 0) {
      this.output.push(`Start xref:XML_Glossary.adoc[Choice] [${this.formatOccurrence(minOccurs, maxOccurs)}]`);
      sequence['xs:choice'].forEach(choice => {
        this.generateChoiceContent(choice);
      });
      this.output.push(`End Choice`);
    } else if (sequence['xs:element']) {
      // Regular sequence of elements
      sequence['xs:element'].forEach(elem => {
        this.generateElementRefFromDef(elem);
      });
    }
  }

  generateChoiceContent(choice) {
    if (!choice) return;

    this.output.push(`Start xref:XML_Glossary.adoc[Choice] [0..*]`);

    if (choice['xs:element']) {
      choice['xs:element'].forEach(elem => {
        this.generateElementRefFromDef(elem);
      });
    }

    this.output.push(`End Choice`);
  }

  generateElementRefFromDef(elem) {
    if (!elem) return;

    const $ = elem.$ || {};
    const minOccurs = $.minOccurs || '0';
    const maxOccurs = $.maxOccurs || '1';
    const occurrence = this.formatOccurrence(minOccurs, maxOccurs);

    if ($.ref) {
      // Reference to another element - check if it's local or from common.xsd
      let elemData = this.elements.has($.ref) ? this.elements.get($.ref) : null;
      let refLink;
      
      if (elemData && elemData.sourceFile === this.sourceFile) {
        // Local reference
        refLink = `xref:#Element:_${$.ref}_xibox[${$.ref}]`;
      } else {
        // Cross-file reference - point to common types doc
        refLink = `xref:Common_XML_tags_and_types.adoc#Element:_${$.ref}_xibox[${$.ref}]`;
      }
      
      this.output.push(`<${refLink}> ... </${refLink}> [${occurrence}]`);
      this.output.push('');
    } else if ($.name) {
      // Check if element has a type attribute
      if ($.type) {
        // Element references a type
        const typeRef = this.getTypeReference($.type);
        this.output.push(`<${$.name}> ${typeRef} </${$.name}> [${occurrence}]`);
        this.output.push('');
      } else {
        // Inline element definition
        const hasChildren = elem['xs:attribute'] || (elem['xs:complexType'] && elem['xs:complexType'][0]);
        
        if (hasChildren) {
          this.output.push('');
          this.output.push(`<${$.name}`);

          // Add inline attributes
        let hasAttrs = false;
          if (elem['xs:attribute']) {
            this.generateAttributeList(elem['xs:attribute'], true);
          hasAttrs = true;
          }

          // Check for inline complex type
          const childType = elem['xs:complexType'];
          if (childType && childType[0]) {
          // Add attributes from the inline complex type
          if (childType[0]['xs:attribute']) {
            this.generateAttributeList(childType[0]['xs:attribute'], !hasAttrs);
          }

            this.output.push(`> [${occurrence}]`);
            this.output.push('');
            this.generateComplexTypeContent(childType[0]);
            this.output.push(`</${$.name}>`);
            this.output.push('');
          } else {
            this.output.push(`/> [${occurrence}]`);
            this.output.push('');
          }
        } else {
          this.output.push(`<${$.name}/> [${occurrence}]`);
          this.output.push('');
        }
      }
    }
  }

  formatOccurrence(min, max) {
    min = min || '0';
    max = max || '1';

    if (max === 'unbounded') {
      return `${min}..*`;
    }
    return `${min}..${max}`;
  }

  generateTypeDefinitions() {
    // Filter types that are defined in the current source file only
    const localTypes = Array.from(this.types.entries())
      .filter(([_, data]) => data.sourceFile === this.sourceFile)
      .sort((a, b) => a[0].localeCompare(b[0]));
    
    const localSimpleTypes = Array.from(this.simpleTypes.entries())
      .filter(([_, data]) => data.sourceFile === this.sourceFile)
      .sort((a, b) => a[0].localeCompare(b[0]));
    
    if (localTypes.length > 0 || localSimpleTypes.length > 0) {
      this.output.push('== Global Definitions');
      this.output.push('');
    }

    localTypes.forEach(([name, data]) => {
      this.generateComplexTypeDefinition(name, data.type);
    });

    localSimpleTypes.forEach(([name, data]) => {
      this.generateSimpleTypeDefinition(name, data.type);
    });
  }

  generateComplexTypeDefinition(name, type) {
    this.output.push(`=== Type: ${name}`);
    this.output.push('');
    this.output.push('[cols=",",]');
    this.output.push('|===');
    this.output.push('|Super-types: |None');
    this.output.push('|Sub-types: |None');
    this.output.push('|===');
    this.output.push('');

    // Add documentation if present
    if (type['xs:annotation']) {
      type['xs:annotation'].forEach(ann => {
        if (ann['xs:documentation'] && ann['xs:documentation'][0]) {
          const doc = ann['xs:documentation'][0];
          const text = typeof doc === 'string' ? doc : doc.text || doc;
          if (text && text.trim()) {
            this.output.push(text.trim());
            this.output.push('');
          }
        }
      });
    }

    this.output.push('XML Instance Representation');
    this.output.push('');
    this.output.push(`[[Type:_${name}_xibox]]`);
    this.output.push('<...');

    // Add attributes
    if (type['xs:attribute']) {
      this.generateAttributeList(type['xs:attribute'], true);
    }

    // Add sequence/choice content
    if (type['xs:sequence']) {
      type['xs:sequence'].forEach(seq => {
        this.generateSequenceContent(seq);
      });
    }

    if (type['xs:choice']) {
      type['xs:choice'].forEach(choice => {
        this.generateChoiceContent(choice);
      });
    }

    // Handle simple content extension
    if (type['xs:simpleContent']) {
      type['xs:simpleContent'].forEach(sc => {
        if (sc['xs:extension']) {
          sc['xs:extension'].forEach(ext => {
            if (ext['xs:attribute']) {
              this.generateAttributeList(ext['xs:attribute'], true);
            }
          });
        }
      });
    }

    this.output.push('/>');
    this.output.push('');
  }

  generateSimpleTypeDefinition(name, type) {
    this.output.push(`=== Type: ${name}`);
    this.output.push('');
    this.output.push('[cols=",",]');
    this.output.push('|===');
    
    // Try to determine base type
    let baseType = 'xs:string';
    if (type['xs:restriction'] && type['xs:restriction'][0] && type['xs:restriction'][0].$ && type['xs:restriction'][0].$.base) {
      baseType = type['xs:restriction'][0].$.base;
    } else if (type['xs:union'] && type['xs:union'][0] && type['xs:union'][0].$ && type['xs:union'][0].$.memberTypes) {
      baseType = 'union';
    }

    this.output.push(`|Super-types: |${baseType} < *${name}* (by restriction)`);
    this.output.push('|Sub-types: |None');
    this.output.push('|===');
    this.output.push('');

    // Add documentation if present
    if (type['xs:annotation']) {
      type['xs:annotation'].forEach(ann => {
        if (ann['xs:documentation'] && ann['xs:documentation'][0]) {
          const doc = ann['xs:documentation'][0];
          const text = typeof doc === 'string' ? doc : doc.text || doc;
          if (text && text.trim()) {
            this.output.push(text.trim());
            this.output.push('');
          }
        }
      });
    }

    // Handle restrictions
    if (type['xs:restriction']) {
      type['xs:restriction'].forEach(restriction => {
        const $ = restriction.$ || {};
        
        this.output.push(`* Base XSD Type: ${$.base || 'xs:string'}`);
        this.output.push('');

        // Add restriction details
        if (restriction['xs:minInclusive']) {
          restriction['xs:minInclusive'].forEach(mi => {
            const val = mi.$ ? mi.$.value : mi.value;
            this.output.push(`* _value_ >= ${val}`);
          });
        }

        if (restriction['xs:maxInclusive']) {
          restriction['xs:maxInclusive'].forEach(ma => {
            const val = ma.$ ? ma.$.value : ma.value;
            this.output.push(`* _value_ <= ${val}`);
          });
        }

        if (restriction['xs:pattern']) {
          restriction['xs:pattern'].forEach(pat => {
            const val = pat.$ ? pat.$.value : pat.value;
            this.output.push(`* _pattern_ = ${val}`);
          });
        }

        if (restriction['xs:enumeration']) {
          const enums = restriction['xs:enumeration'].map(e => {
            const val = e.$ ? e.$.value : e.value;
            return `'${val}'`;
          });
          this.output.push(`* _value_ comes from list: {${enums.join('|')}}`);
        }

        if (restriction['xs:minInclusive'] || restriction['xs:maxInclusive'] || 
            restriction['xs:pattern'] || restriction['xs:enumeration']) {
          this.output.push('');
        }
      });
    }

    // Handle union types
    if (type['xs:union']) {
      type['xs:union'].forEach(union => {
        const $ = union.$ || {};
        if ($.memberTypes) {
          this.output.push('* Union of following types:');
          const memberTypes = $.memberTypes.split(' ');
          memberTypes.forEach(mt => {
            const ref = this.getTypeReference(mt);
            this.output.push(`** ${ref}`);
          });
          this.output.push('');
        }
      });
    }

    this.output.push('XML Instance Representation');
    this.output.push('');
    this.output.push(`[[Type:_${name}_xibox]]`);
    this.output.push('<...');
    this.output.push('/>');
    this.output.push('');
  }

  getTypeReference(type) {
    if (!type) return 'xs:string';

    // Built-in XSD types
    if (type.startsWith('xs:')) {
      return type;
    }

    // Custom types - create reference based on source file
    let typeData = this.types.has(type) ? this.types.get(type) : 
                   this.simpleTypes.has(type) ? this.simpleTypes.get(type) : null;
    
    if (typeData) {
      const isLocal = typeData.sourceFile === this.sourceFile;
      if (isLocal) {
        // Local reference - use just anchor
        return `xref:#Type:_${type}_xibox[${type}]`;
      } else {
        // Cross-file reference - point to common types doc
        return `xref:Common_XML_tags_and_types.adoc#Type:_${type}_xibox[${type}]`;
      }
    }

    return type;
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.error('Usage: node xsd-to-asciidoc.js <input.xsd> [<output.adoc>]');
    console.error('');
    console.error('Converts an XSD (XML Schema) file to AsciiDoc format.');
    console.error('If output file is not specified, writes to stdout.');
    process.exit(1);
  }

  const inputPath = args[0];
  const outputPath = args[1];

  try {
    if (!fs.existsSync(inputPath)) {
      console.error(`Error: Input file not found: ${inputPath}`);
      process.exit(1);
    }

    const converter = new XsdToAsciidoc();
    
    console.error(`Parsing XSD from ${inputPath}...`);
    await converter.parseXsd(inputPath);
    
    console.error('Generating AsciiDoc...');
    const result = converter.generate();

    if (outputPath) {
      fs.writeFileSync(outputPath, result);
      console.error(`Output written to ${outputPath}`);
    } else {
      console.log(result);
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
    if (process.env.DEBUG) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

main().catch(error => {
  console.error(`Fatal error: ${error.message}`);
  process.exit(1);
});

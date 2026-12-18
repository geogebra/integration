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
  constructor() {
    this.output = [];
    this.elements = new Map();
    this.types = new Map();
    this.simpleTypes = new Map();
    this.schemaObj = null;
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
  }

  generate() {
    this.generateHeader();
    this.collectDefinitions();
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

  collectDefinitions() {
    if (!this.schemaObj) return;

    // Collect elements
    if (this.schemaObj['xs:element']) {
      this.schemaObj['xs:element'].forEach(elem => {
        const name = elem.$ ? elem.$.name : elem.name;
        if (name) {
          this.elements.set(name, elem);
        }
      });
    }

    // Collect complex types
    if (this.schemaObj['xs:complexType']) {
      this.schemaObj['xs:complexType'].forEach(type => {
        const name = type.$ ? type.$.name : type.name;
        if (name) {
          this.types.set(name, type);
        }
      });
    }

    // Collect simple types
    if (this.schemaObj['xs:simpleType']) {
      this.schemaObj['xs:simpleType'].forEach(type => {
        const name = type.$ ? type.$.name : type.name;
        if (name) {
          this.simpleTypes.set(name, type);
        }
      });
    }
  }

  generateGlobalDeclarations() {
    if (this.elements.size === 0) return;

    this.output.push('== Global Declarations');
    this.output.push('');

    // Generate elements in a reasonable order
    const sortedElements = Array.from(this.elements.entries())
      .sort((a, b) => a[0].localeCompare(b[0]));
    
    sortedElements.forEach(([name, element]) => {
      this.generateElement(name, element);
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
      hasAttrs = true;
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

  generateComplexTypeContent(complexType, depth) {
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
      // Reference to another element
      this.output.push(`<xref:Common_XML_tags_and_types.adoc[${$.ref}]> ... </xref:Common_XML_tags_and_types.adoc[${$.ref}]> [${occurrence}]`);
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
          if (elem['xs:attribute']) {
            this.generateAttributeList(elem['xs:attribute'], true);
          }

          // Check for inline complex type
          const childType = elem['xs:complexType'];
          if (childType && childType[0]) {
            this.output.push(`> [${occurrence}]`);
            this.output.push('');
            this.generateComplexTypeContent(childType[0], 1);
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
    // Generate complex types
    const sortedTypes = Array.from(this.types.entries())
      .sort((a, b) => a[0].localeCompare(b[0]));
    
    if (sortedTypes.length > 0 || this.simpleTypes.size > 0) {
      this.output.push('== Global Definitions');
      this.output.push('');
    }

    sortedTypes.forEach(([name, type]) => {
      this.generateComplexTypeDefinition(name, type);
    });

    // Generate simple types
    const sortedSimpleTypes = Array.from(this.simpleTypes.entries())
      .sort((a, b) => a[0].localeCompare(b[0]));
    
    sortedSimpleTypes.forEach(([name, type]) => {
      this.generateSimpleTypeDefinition(name, type);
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

    // Custom types - create reference to type anchor
    if (this.types.has(type) || this.simpleTypes.has(type)) {
      return `xref:Common_XML_tags_and_types.adoc#Type:_${type}_xibox[${type}]`;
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

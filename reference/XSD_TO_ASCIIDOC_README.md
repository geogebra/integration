# XSD to AsciiDoc Converter

A Node.js command-line tool that converts XML Schema (XSD) files to AsciiDoc format, generating reference documentation similar to GeoGebra's XML schema documentation.

## Features

- **Element Documentation**: Extracts global element definitions with attributes and child elements
- **Type Documentation**: Generates documentation for both complex and simple types
- **AsciiDoc Format**: Produces well-structured AsciiDoc output with cross-references
- **XSD Support**: Handles complex types, simple types with restrictions, unions, and nested structures
- **Automatic Cross-References**: Creates internal document links between related types and elements

## Installation

```bash
npm install xml2js
```

## Usage

```bash
node xsd-to-asciidoc.js <input.xsd> [<output.adoc>]
```

### Examples

Convert XSD to AsciiDoc and save to file:
```bash
node xsd-to-asciidoc.js schema.xsd output.adoc
```

Convert XSD and write to stdout:
```bash
node xsd-to-asciidoc.js schema.xsd
```

Get help:
```bash
node xsd-to-asciidoc.js -h
```

## Output Format

The script generates AsciiDoc output with the following structure:

### Global Declarations Section
- Lists all global elements defined in the schema
- Shows XML structure with attributes and child elements
- Uses AsciiDoc cross-references for type references

### Global Definitions Section
- Documents all complex types with their structure
- Documents all simple types with restrictions and patterns
- Includes type hierarchy and constraints

### Example Output

```asciidoc
=== Element: construction

XML Instance Representation

[[Element:_construction_xibox]]
<construction

title="xs:string [0..1]"

author="xs:string [0..1]"

date="xs:string [0..1]"
>
...
</construction>

=== Type: animation

[cols=",",]
|===
|Super-types: |None
|Sub-types: |None
|===

XML Instance Representation

[[Type:_animation_xibox]]
<...

step="xs:string [0..1]"

speed="xs:string [0..1]"

type="xref:Common_XML_tags_and_types.adoc[nonNegInt] [0..1]"

playing="xs:boolean [0..1]"
/>
```

## Attribute Cardinality Notation

The script uses the following notation for attribute and element cardinality:

- `[0..1]` - Optional (zero or one occurrence)
- `[1]` - Required (exactly one occurrence)
- `[0..*]` - Zero or more occurrences
- `[1..*]` - One or more occurrences

## Supported XSD Features

### Elements
- Global elements with complex and simple types
- Element references
- Nested sequences and choices
- Element attributes

### Complex Types
- Sequence compositions
- Choice compositions
- Attributes
- Simple content extensions

### Simple Types
- Restrictions with:
  - Minimum and maximum inclusive values
  - Pattern constraints
  - Enumeration values
- Union types

## Dependencies

- **xml2js**: XML to JavaScript object converter (required)

Install with:
```bash
npm install xml2js
```

## Error Handling

The script provides helpful error messages:

```bash
Error: Input file not found: schema.xsd
```

For detailed error diagnostics, set the DEBUG environment variable:
```bash
DEBUG=1 node xsd-to-asciidoc.js schema.xsd
```

## Notes

- Generated AsciiDoc uses internal cross-references that assume the output file is `Common_XML_tags_and_types.adoc`
- Type references are automatically formatted as AsciiDoc cross-references
- Built-in XSD types (xs:string, xs:int, etc.) are not cross-referenced
- Documentation from XSD annotations is included in the output

## License

This tool is part of the GeoGebra integration project.

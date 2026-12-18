wget https://geogebra.org/apps/xsd/ggb.xsd
wget https://geogebra.org/apps/xsd/ggt.xsd
wget https://geogebra.org/apps/xsd/common.xsd
node xsd-to-asciidoc.js ggb.xsd modules/ROOT/pages/XML_tags_in_geogebra_xml.adoc
node xsd-to-asciidoc.js ggt.xsd modules/ROOT/pages/XML_tags_in_geogebra_macro_xml.adoc
node xsd-to-asciidoc.js common.xsd modules/ROOT/pages/Common_XML_tags_and_types.adoc
rm *.xsd

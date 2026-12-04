<?xml version="1.0" encoding="UTF-8"?>
<schema xmlns="http://purl.oclc.org/dsdl/schematron"
        xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
        queryBinding="xslt3">
    <ns prefix="a"  uri="urn:fixture:alpha"/>
    <ns prefix="xs" uri="http://www.w3.org/2001/XMLSchema"/>
    <ns prefix="f"  uri="urn:local:functions"/>

    <xsl:function name="f:total" as="xs:decimal">
        <xsl:param name="amounts" as="element()*"/>
        <xsl:sequence select="sum(for $x in $amounts return xs:decimal($x))"/>
    </xsl:function>

    <pattern id="rule-ALPHA1" errorType="Fixture errors" ruleId="ALPHA1">
        <p class="rule">Country is a European Union member.</p>
        <p class="description">The country must be one of FR, DE or LU.</p>
        <rule context="a:country">
            <assert test="matches(., '^(FR|DE|LU)$')">[ALPHA1] Country <value-of select="."/> is not supported.</assert>
        </rule>
    </pattern>

    <pattern id="rule-ALPHA2" errorType="Fixture errors" ruleId="ALPHA2">
        <p class="rule">Amounts add up to at most 1000.</p>
        <p class="description">The sum of every amount must not exceed 1000.</p>
        <rule context="a:alpha">
            <assert test="f:total(a:amount) le 1000">[ALPHA2] Total <value-of select="f:total(a:amount)"/> exceeds 1000.</assert>
        </rule>
    </pattern>
</schema>

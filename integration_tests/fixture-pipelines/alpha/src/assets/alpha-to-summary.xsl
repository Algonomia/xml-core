<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="3.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:a="urn:fixture:alpha" exclude-result-prefixes="a">
    <xsl:output method="xml" indent="no"/>
    <xsl:template match="/a:alpha">
        <summary fixture="alpha" country="{a:country}" count="{count(a:amount)}" total="{format-number(sum(a:amount), '0.00')}"/>
    </xsl:template>
</xsl:stylesheet>

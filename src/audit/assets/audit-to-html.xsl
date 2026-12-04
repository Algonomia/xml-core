<?xml version="1.0" encoding="UTF-8"?>
<!--
    audit-to-html.xsl — generic renderer for audit-tables.xsd documents.

    Reads a document in the urn:algoreg:audit:v1 namespace and emits a full
    HTML page: a left-side TOC reflecting the section/instance tree, and a
    main pane rendering each table according to its shape (kv | grid | list).

    Any document valid against audit-tables.xsd is rendered, whatever the
    declaration it projects.
-->
<xsl:stylesheet version="1.0"
    xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
    xmlns:audit="urn:algoreg:audit:v1"
    exclude-result-prefixes="audit">

    <xsl:output method="html" indent="yes" encoding="UTF-8"
                doctype-system="about:legacy-compat"/>

    <!-- ============================================================ -->
    <!--                          ROOT                                 -->
    <!-- ============================================================ -->
    <xsl:template match="/audit:document">
        <html lang="en">
            <head>
                <meta charset="UTF-8"/>
                <title>
                    <xsl:choose>
                        <xsl:when test="audit:meta/audit:title">
                            <xsl:value-of select="audit:meta/audit:title"/>
                        </xsl:when>
                        <xsl:otherwise>Audit View</xsl:otherwise>
                    </xsl:choose>
                </title>
                <style>
                    <xsl:call-template name="css"/>
                </style>
            </head>
            <body>
                <header class="audit-header">
                    <h1>
                        <xsl:value-of select="audit:meta/audit:title"/>
                    </h1>
                    <xsl:if test="audit:meta/audit:source-doc">
                        <div class="meta">
                            <span class="meta-label">Source: </span>
                            <xsl:value-of select="audit:meta/audit:source-doc"/>
                            <xsl:if test="audit:meta/audit:source-schema">
                                <span class="meta-sep"> · </span>
                                <span class="meta-label">Schema: </span>
                                <xsl:value-of select="audit:meta/audit:source-schema"/>
                            </xsl:if>
                        </div>
                    </xsl:if>
                </header>
                <div class="audit-layout">
                    <nav class="audit-toc">
                        <ol class="toc-root">
                            <xsl:apply-templates select="audit:section" mode="toc"/>
                        </ol>
                    </nav>
                    <main class="audit-main">
                        <xsl:apply-templates select="audit:section" mode="body"/>
                    </main>
                </div>
            </body>
        </html>
    </xsl:template>

    <!-- ============================================================ -->
    <!--                         TOC                                   -->
    <!-- ============================================================ -->

    <xsl:template match="audit:section" mode="toc">
        <li class="toc-section">
            <a href="#{generate-id()}">
                <span class="toc-id">
                    <xsl:value-of select="@id"/>
                </span>
                <xsl:text> </xsl:text>
                <span class="toc-title">
                    <xsl:value-of select="@title"/>
                </span>
            </a>
            <xsl:if test="audit:section | audit:instance">
                <ol>
                    <xsl:apply-templates select="audit:section | audit:instance" mode="toc"/>
                </ol>
            </xsl:if>
        </li>
    </xsl:template>

    <xsl:template match="audit:instance" mode="toc">
        <li class="toc-instance">
            <a href="#{generate-id()}">
                <span class="toc-instance-kind">
                    <xsl:value-of select="@kind"/>
                    <xsl:text>: </xsl:text>
                </span>
                <span class="toc-instance-label">
                    <xsl:value-of select="@label"/>
                </span>
            </a>
            <xsl:if test="audit:section | audit:instance">
                <ol>
                    <xsl:apply-templates select="audit:section | audit:instance" mode="toc"/>
                </ol>
            </xsl:if>
        </li>
    </xsl:template>

    <!-- ============================================================ -->
    <!--                         BODY                                  -->
    <!-- ============================================================ -->

    <xsl:template match="audit:section" mode="body">
        <section class="audit-section" id="{generate-id()}">
            <h2 class="section-header">
                <span class="section-id">
                    <xsl:value-of select="@id"/>
                </span>
                <xsl:text> </xsl:text>
                <span class="section-title">
                    <xsl:value-of select="@title"/>
                </span>
            </h2>
            <xsl:apply-templates select="audit:section | audit:instance | audit:table" mode="body"/>
        </section>
    </xsl:template>

    <xsl:template match="audit:instance" mode="body">
        <section class="audit-instance" id="{generate-id()}">
            <h3 class="instance-header">
                <span class="instance-kind">
                    <xsl:value-of select="@kind"/>
                    <xsl:text>: </xsl:text>
                </span>
                <span class="instance-label">
                    <xsl:value-of select="@label"/>
                </span>
            </h3>
            <xsl:apply-templates select="audit:section | audit:instance | audit:table" mode="body"/>
        </section>
    </xsl:template>

    <xsl:template match="audit:table" mode="body">
        <xsl:choose>
            <xsl:when test="@shape='kv'">
                <xsl:call-template name="table-kv"/>
            </xsl:when>
            <xsl:when test="@shape='grid'">
                <xsl:call-template name="table-grid"/>
            </xsl:when>
            <xsl:when test="@shape='list'">
                <xsl:call-template name="table-list"/>
            </xsl:when>
        </xsl:choose>
    </xsl:template>

    <!-- ============================================================ -->
    <!--                      TABLE SHAPES                             -->
    <!-- ============================================================ -->

    <xsl:template name="table-kv">
        <table class="audit-table audit-kv">
            <xsl:if test="@title">
                <caption>
                    <xsl:value-of select="@title"/>
                </caption>
            </xsl:if>
            <tbody>
                <xsl:for-each select="audit:row">
                    <tr>
                        <th class="row-label" scope="row">
                            <xsl:value-of select="@label"/>
                        </th>
                        <td>
                            <xsl:apply-templates select="audit:cell | audit:fixed"/>
                        </td>
                    </tr>
                </xsl:for-each>
            </tbody>
        </table>
    </xsl:template>

    <xsl:template name="table-grid">
        <table class="audit-table audit-grid">
            <xsl:if test="@title">
                <caption>
                    <xsl:value-of select="@title"/>
                </caption>
            </xsl:if>
            <thead>
                <tr>
                    <th></th>
                    <xsl:for-each select="audit:cols/audit:col">
                        <th scope="col">
                            <xsl:value-of select="@label"/>
                        </th>
                    </xsl:for-each>
                </tr>
            </thead>
            <tbody>
                <xsl:for-each select="audit:row">
                    <xsl:choose>
                        <xsl:when test="@group">
                            <tr class="row-group">
                                <td colspan="{count(../audit:cols/audit:col) + 1}">
                                    <xsl:value-of select="@group"/>
                                </td>
                            </tr>
                        </xsl:when>
                        <xsl:otherwise>
                            <tr>
                                <th class="row-label" scope="row">
                                    <xsl:value-of select="@label"/>
                                </th>
                                <xsl:for-each select="audit:cell | audit:fixed">
                                    <td>
                                        <xsl:apply-templates select="."/>
                                    </td>
                                </xsl:for-each>
                            </tr>
                        </xsl:otherwise>
                    </xsl:choose>
                </xsl:for-each>
            </tbody>
        </table>
    </xsl:template>

    <xsl:template name="table-list">
        <table class="audit-table audit-list">
            <xsl:if test="@title">
                <caption>
                    <xsl:value-of select="@title"/>
                </caption>
            </xsl:if>
            <thead>
                <tr>
                    <xsl:for-each select="audit:cols/audit:col">
                        <th scope="col">
                            <xsl:value-of select="@label"/>
                        </th>
                    </xsl:for-each>
                </tr>
            </thead>
            <tbody>
                <xsl:for-each select="audit:row">
                    <xsl:choose>
                        <xsl:when test="@group">
                            <tr class="row-group">
                                <td colspan="{count(../audit:cols/audit:col)}">
                                    <xsl:value-of select="@group"/>
                                </td>
                            </tr>
                        </xsl:when>
                        <xsl:otherwise>
                            <tr>
                                <xsl:for-each select="audit:cell | audit:fixed">
                                    <td>
                                        <xsl:apply-templates select="."/>
                                    </td>
                                </xsl:for-each>
                            </tr>
                        </xsl:otherwise>
                    </xsl:choose>
                </xsl:for-each>
            </tbody>
        </table>
    </xsl:template>

    <!-- ============================================================ -->
    <!--                      CELL RENDERING                           -->
    <!-- ============================================================ -->

    <xsl:template match="audit:cell">
        <span class="cell-value" title="{@xpath}">
            <xsl:choose>
                <!-- List mode: multiple <audit:value> children, render as comma-separated. -->
                <xsl:when test="count(audit:value) &gt; 1">
                    <xsl:for-each select="audit:value">
                        <xsl:if test="position() &gt; 1">
                            <span class="cell-sep">, </span>
                        </xsl:if>
                        <span class="cell-item">
                            <xsl:apply-templates select="../audit:type/*" mode="format-value">
                                <xsl:with-param name="value" select="string(.)"/>
                            </xsl:apply-templates>
                        </span>
                    </xsl:for-each>
                </xsl:when>
                <!-- Single mode (default, or single value, or omitted-value optional). -->
                <xsl:otherwise>
                    <xsl:apply-templates select="audit:type/*" mode="format-value">
                        <xsl:with-param name="value" select="string(audit:value)"/>
                    </xsl:apply-templates>
                </xsl:otherwise>
            </xsl:choose>
        </span>
    </xsl:template>

    <xsl:template match="audit:fixed">
        <span class="cell-fixed">
            <xsl:value-of select="."/>
        </span>
    </xsl:template>

    <!-- Per-type value formatting. The renderer's only domain choice: how to
         turn a raw string + a type descriptor into a display string. -->

    <xsl:template match="audit:string" mode="format-value">
        <xsl:param name="value"/>
        <xsl:value-of select="$value"/>
    </xsl:template>

    <xsl:template match="audit:integer" mode="format-value">
        <xsl:param name="value"/>
        <xsl:if test="$value != ''">
            <xsl:value-of select="format-number(number($value), '#,##0')"/>
        </xsl:if>
    </xsl:template>

    <xsl:template match="audit:decimal" mode="format-value">
        <xsl:param name="value"/>
        <xsl:if test="$value != ''">
            <xsl:variable name="precision">
                <xsl:choose>
                    <xsl:when test="@precision"><xsl:value-of select="@precision"/></xsl:when>
                    <xsl:otherwise>2</xsl:otherwise>
                </xsl:choose>
            </xsl:variable>
            <xsl:variable name="zeros">
                <xsl:call-template name="repeat-char">
                    <xsl:with-param name="char">0</xsl:with-param>
                    <xsl:with-param name="n" select="$precision"/>
                </xsl:call-template>
            </xsl:variable>
            <xsl:variable name="fmt">
                <xsl:choose>
                    <xsl:when test="$precision &gt; 0">
                        <xsl:value-of select="concat('#,##0.', $zeros)"/>
                    </xsl:when>
                    <xsl:otherwise>#,##0</xsl:otherwise>
                </xsl:choose>
            </xsl:variable>
            <xsl:value-of select="format-number(number($value), $fmt)"/>
        </xsl:if>
    </xsl:template>

    <xsl:template match="audit:enum" mode="format-value">
        <xsl:param name="value"/>
        <xsl:value-of select="$value"/>
    </xsl:template>

    <xsl:template match="audit:boolean" mode="format-value">
        <xsl:param name="value"/>
        <xsl:choose>
            <xsl:when test="$value = 'true'">Yes</xsl:when>
            <xsl:when test="$value = 'false'">No</xsl:when>
            <xsl:otherwise>
                <xsl:value-of select="$value"/>
            </xsl:otherwise>
        </xsl:choose>
    </xsl:template>

    <xsl:template match="audit:date | audit:dateTime" mode="format-value">
        <xsl:param name="value"/>
        <xsl:value-of select="$value"/>
    </xsl:template>

    <!-- Helper: emit N copies of a character (used to build "00...0" for format strings). -->
    <xsl:template name="repeat-char">
        <xsl:param name="char"/>
        <xsl:param name="n"/>
        <xsl:if test="$n &gt; 0">
            <xsl:value-of select="$char"/>
            <xsl:call-template name="repeat-char">
                <xsl:with-param name="char" select="$char"/>
                <xsl:with-param name="n" select="$n - 1"/>
            </xsl:call-template>
        </xsl:if>
    </xsl:template>

    <!-- ============================================================ -->
    <!--                           CSS                                 -->
    <!-- ============================================================ -->

    <xsl:template name="css">
<![CDATA[
* { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
       margin: 0; padding: 0; color: #222; background: #fff; }
.audit-header { padding: 0.75rem 1.5rem; background: #f6f6f6; border-bottom: 1px solid #ddd; }
.audit-header h1 { margin: 0; font-size: 1.1rem; font-weight: 600; }
.audit-header .meta { font-size: 0.75rem; color: #666; margin-top: 0.25rem; }
.audit-header .meta-label { color: #888; }

.audit-layout { display: flex; height: calc(100vh - 64px); }

.audit-toc { width: 340px; flex-shrink: 0; overflow-y: auto;
             padding: 1rem; border-right: 1px solid #ddd;
             background: #fafafa; font-size: 0.8125rem; }
.audit-toc ol { list-style: none; padding-left: 1rem; margin: 0; }
.audit-toc > ol { padding-left: 0; }
.audit-toc li { margin: 0.15rem 0; }
.audit-toc a { text-decoration: none; color: #1565c0; display: inline-block; padding: 0.1rem 0; }
.audit-toc a:hover { text-decoration: underline; }
.toc-id { font-weight: 600; color: #333; font-variant-numeric: tabular-nums; }
.toc-instance > a { font-style: italic; color: #5e5e5e; }
.toc-instance-kind { color: #999; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }

.audit-main { flex: 1; overflow-y: auto; padding: 1rem 2rem 4rem; }
.audit-section { margin-bottom: 2rem; }
.audit-instance { margin: 1rem 0 1.5rem; padding: 0.5rem 0 0.5rem 1rem;
                  border-left: 3px solid #c8c8c8; }
.section-header { font-size: 1.1rem; margin: 1.25rem 0 0.5rem; font-weight: 600; }
.section-id { color: #555; font-variant-numeric: tabular-nums; }
.instance-header { font-size: 0.9rem; margin: 0 0 0.5rem; color: #555; font-weight: 500; }
.instance-kind { color: #999; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }

.audit-table { border-collapse: collapse; width: 100%; max-width: 1100px;
               margin: 0.5rem 0 1.25rem; font-size: 0.8125rem; }
.audit-table caption { text-align: left; font-weight: 600; padding: 0.5rem 0; }
.audit-table th, .audit-table td { border: 1px solid #cfcfcf; padding: 0.4rem 0.6rem;
                                   vertical-align: top; text-align: left; }
.audit-table thead th { background: #ececec; font-weight: 600; }
.audit-table tbody tr:nth-child(even) td,
.audit-table tbody tr:nth-child(even) th.row-label { background: #fafafa; }
/* --grey-3 and --grey-10, this document carrying its own stylesheet */
.audit-table tbody tr.row-group td,
.audit-table tbody tr.row-group:nth-child(even) td { background: #DFE4F0; color: #142846; }
.audit-kv .row-label,
.audit-grid .row-label { width: 35%; background: #f0f0f0; font-weight: 500; }

.cell-value { display: inline-block; font-variant-numeric: tabular-nums; }
.cell-value:empty::after { content: "—"; color: #c8c8c8; }
.cell-item { display: inline-block; }
.cell-sep { color: #888; }
.cell-fixed { color: #b0b0b0; font-style: italic; }
]]>
    </xsl:template>

</xsl:stylesheet>

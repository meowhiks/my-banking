/**
 * Extracts named parameter names (:id, :name) in order of first appearance.
 */
export function extractNamedParams(sql: string): string[] {
    const matches = sql.match(/:([a-zA-Z_][a-zA-Z0-9_]*)/g) ?? [];
    const names: string[] = [];
    const seen = new Set<string>();

    for (const match of matches) {
        const name = match.slice(1);
        if (!seen.has(name)) {
            seen.add(name);
            names.push(name);
        }
    }

    return names;
}

/**
 * Converts SQL with :named parameters into PostgreSQL $1, $2, ...
 * Values are passed only via the params array — never concatenated into SQL.
 */
export function toPositionalSql(
    sql: string,
    paramNames: string[],
    argsByName: Record<string, unknown>
): { text: string; values: unknown[] } {
    const values = paramNames.map((name) => {
        if (!(name in argsByName)) {
            throw new Error(
                `[Framework @Query] Missing parameter ":${name}"`
            );
        }
        return argsByName[name];
    });

    const text = sql.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, (_, name: string) => {
        const position = paramNames.indexOf(name) + 1;
        if (position === 0) {
            throw new Error(`[Framework @Query] Unknown parameter ":${name}"`);
        }
        return `$${position}`;
    });

    return { text, values };
}

/**
 * Reads method parameter names from the function source (for :named → args binding).
 */
export function getFunctionParamNames(fn: Function): string[] {
    const source = fn
        .toString()
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');

    const match = source.match(
        /^(?:async\s+)?(?:function\s*[^(]*)?\(?([^)]*)\)?/
    );
    if (!match) {
        return [];
    }

    const rawParams = match[1].trim();
    if (!rawParams) {
        return [];
    }

    return rawParams
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
            const withoutDefault = part.split('=')[0].trim();
            const withoutType = withoutDefault.split(':')[0].trim();
            return withoutType.replace(/^\.\.\./, '');
        })
        .filter((name) => name.length > 0);
}

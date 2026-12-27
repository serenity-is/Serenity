namespace Serenity.Data;

internal class OriginPropertyDictionary
{
    internal Type rowType;
    internal UserEntityOptions? userEntityOptions;
    internal Dictionary<string, PropertyInfo> propertyByName;
    internal Dictionary<string, (string propertyName, ForeignKeyAttribute[] foreignKeys, ISqlJoin join)> joinPropertyByAlias;
    internal Dictionary<string, ISqlJoin> joinPropertyByName;
    internal ILookup<string, ISqlJoin> rowJoinsByAlias;
    internal Dictionary<string, OriginAttribute> originAttrByPropertyName;
    internal Dictionary<(string propertyName, Type dialect), Tuple<PropertyInfo, Type>>? originPropertyByName;
    internal ILookup<string, KeyValuePair<string, OriginAttribute>> originByAlias;
    internal IDictionary<string, string> prefixByAlias;

    internal static ConcurrentDictionary<(Type rowType, Type? userRowType, string userTable, string? userIdColumn), 
        OriginPropertyDictionary> cache = new();

    public OriginPropertyDictionary(Type rowType, UserEntityOptions? userEntityOptions)
    {
        this.rowType = rowType;
        this.userEntityOptions = userEntityOptions;

        propertyByName = new Dictionary<string, PropertyInfo>(StringComparer.OrdinalIgnoreCase);
        foreach (var pi in rowType.GetProperties(BindingFlags.Public | BindingFlags.Instance))
            propertyByName[pi.Name] = pi;

        originAttrByPropertyName = new Dictionary<string, OriginAttribute>(StringComparer.OrdinalIgnoreCase);

        joinPropertyByAlias = new(StringComparer.OrdinalIgnoreCase);
        joinPropertyByName = new(StringComparer.Ordinal);
        foreach (var property in propertyByName.Values)
        {
            var originAttr = property.GetPropertyAttribute<OriginAttribute>();
            if (originAttr != null)
                originAttrByPropertyName[property.Name] = originAttr;

            var lj = property.GetPropertyAttribute<LeftJoinAttribute>();
            var fk = property.GetPropertyAttributes<ForeignKeyAttribute>().ToArray();
            if (lj != null && fk != null)
            {
                joinPropertyByAlias[lj.Alias] = new(property.Name, fk, lj);
                joinPropertyByName[property.Name] = lj;
            }
        }

        rowJoinsByAlias = rowType.GetCustomAttributes().OfType<ISqlJoin>()
            .ToLookup(x => x.Alias, StringComparer.OrdinalIgnoreCase);

        originByAlias = originAttrByPropertyName.ToLookup(x => GetJoinAlias(x.Value)!, StringComparer.OrdinalIgnoreCase);
        prefixByAlias = originByAlias.ToDictionary(x => x.Key, x =>
        {
            if (joinPropertyByAlias.TryGetValue(x.Key, out var joinProperty))
            {
                if (joinProperty.join.PropertyPrefix != null)
                    return joinProperty.join.PropertyPrefix;

                if (joinProperty.propertyName.EndsWith("ID", StringComparison.Ordinal) ||
                    joinProperty.propertyName.EndsWith("Id", StringComparison.Ordinal))
                    return joinProperty.propertyName[0..^2];
            }

            if (rowJoinsByAlias[x.Key].LastOrDefault(join => join.PropertyPrefix != null) is { } rowJoin)
                return rowJoin.PropertyPrefix!;

            return DeterminePrefix(x.Select(z => z.Key));
        });
    }

    private string GetJoinAlias(OriginAttribute attr)
    {
        var join = attr?.Join;
        if (!string.IsNullOrEmpty(join) &&
            !rowJoinsByAlias.Contains(join) &&
            !joinPropertyByAlias.ContainsKey(join) &&
            joinPropertyByName.TryGetValue(join, out ISqlJoin? s))
            return s.Alias;

        return join!;
    }

    /// <summary>
    /// Gets the join of the row with the alias that is for the dialect, as a row can have one for each of them.
    /// </summary>
    private ISqlJoin? GetRowJoin(string alias, DialectExpressionSelector expressionSelector)
    {
        var joins = rowJoinsByAlias[alias];
        return expressionSelector.GetBestMatch(joins, x => x.Dialect) ?? joins.LastOrDefault();
    }

    private static string DeterminePrefix(IEnumerable<string> items)
    {
        if (items.Count() < 2)
            return "";

        var enumerator = items.GetEnumerator();
        enumerator.MoveNext();
        string prefix = enumerator.Current ?? "";
        while (prefix.Length > 0 && enumerator.MoveNext())
        {
            var current = enumerator.Current ?? "";
            if (current.Length < prefix.Length)
                prefix = prefix[..current.Length];

            while (!current.StartsWith(prefix, StringComparison.Ordinal) && prefix.Length > 0)
                prefix = prefix[0..^1];
        }

        return prefix;
    }

    public static OriginPropertyDictionary GetPropertyDictionary(Type rowType, UserEntityOptions? userEntityOptions)
    {
        var cacheKey = (rowType,
            userEntityOptions?.RowType,
            userEntityOptions?.TableName ?? "Users",
            userEntityOptions?.IdColumnName ?? "UserId");

        return cache.GetOrAdd(cacheKey, _ => new OriginPropertyDictionary(rowType, userEntityOptions));
    }

    private Tuple<PropertyInfo, Type> GetOriginProperty(string propertyName, DialectExpressionSelector expressionSelector)
    {
        Type originType;
        Tuple<PropertyInfo, Type>? pi;
        // the join, and so the row it is from, can be another one for each dialect
        var key = (propertyName, expressionSelector.Dialect.GetType());
        var d = originPropertyByName;
        if (d == null)
        {
            d = new Dictionary<(string, Type), Tuple<PropertyInfo, Type>>
            {
                [key] = pi = new Tuple<PropertyInfo, Type>(
                    GetOriginProperty(propertyByName[propertyName],
                        originAttrByPropertyName[propertyName], expressionSelector, 
                        out originType), originType)
            };
            originPropertyByName = d;
        }
        else if (!d.TryGetValue(key, out pi))
        {
            // Copy-on-write: keep the entries already resolved for other properties,
            // otherwise each new property would evict all previously cached ones.
            d = new Dictionary<(string, Type), Tuple<PropertyInfo, Type>>(d)
            {
                [key] = pi = new Tuple<PropertyInfo, Type>(
                    GetOriginProperty(propertyByName[propertyName],
                        originAttrByPropertyName[propertyName], expressionSelector, 
                        out originType), originType)
            };
            originPropertyByName = d;
        }

        return pi;
    }

    private PropertyInfo GetOriginProperty(PropertyInfo property, OriginAttribute origin,
        DialectExpressionSelector expressionSelector, out Type originRowType)
    {
        var joinAlias = GetJoinAlias(origin);

        if (joinPropertyByAlias.TryGetValue(joinAlias!, out var joinProperty))
        {
            var joinPropertyName = joinProperty.propertyName;
            var fk = expressionSelector.GetBestMatch(joinProperty.foreignKeys, x => x.Dialect);
            var lj = joinProperty.join;
            originRowType = (lj.RowType ?? (fk is UserIdJoinKeyAttribute ? userEntityOptions?.RowType : null) ?? fk!.RowType) ?? throw new ArgumentOutOfRangeException(nameof(origin), string.Format(
                    "Property '{0}' on row type '{1}' has a [Origin] attribute, " +
                    "but [ForeignKey] and [LeftJoin] attributes on related join " +
                    "property '{2}' doesn't use a typeof(SomeRow)!",
                        property.Name, rowType.Name, joinPropertyName));
        }
        else if (GetRowJoin(joinAlias!, expressionSelector) is { } rowJoin)
        {
            originRowType = rowJoin.RowType ?? throw new ArgumentOutOfRangeException(nameof(origin), string.Format(
                    "Property '{0}' on row type '{1}' has a [Origin] attribute, " +
                    "but related join declaration ({2}) on row has no RowType!",
                        property.Name, rowType.Name, joinAlias));
        }
        else
        {
            throw new ArgumentOutOfRangeException(nameof(origin), string.Format(
                "Property '{0}' on row type '{1}' has a [Origin] attribute, " +
                "but declaration of join '{2}' is not found!",
                    property.Name, rowType.Name, joinAlias));
        }

        var originDictionary = GetPropertyDictionary(originRowType, userEntityOptions);
        string originPropertyName;
        PropertyInfo? originProperty = null;

        if (origin.Property != null)
            originPropertyName = origin.Property;
        else
        {
            var prefix = prefixByAlias[GetJoinAlias(origin)!];
            if (prefix != null &&
                prefix.Length > 0 &&
                property.Name.StartsWith(prefix, StringComparison.Ordinal) &&
                property.Name.Length > prefix.Length &&
                originDictionary.propertyByName.TryGetValue(
                    property.Name[prefix.Length..], out originProperty))
            {
                originPropertyName = originProperty.Name;
            }
            else
                originPropertyName = property.Name;
        }

        if (originProperty == null &&
            !originDictionary.propertyByName.TryGetValue(originPropertyName, out originProperty))
        {
            throw new ArgumentOutOfRangeException(nameof(origin), string.Format(
                "Property '{0}' on row type '{1}' has a [Origin] attribute, " +
                "but its corresponding property '{2}' on row type '{3}' is not found!",
                    property.Name, rowType.Name, originPropertyName, originRowType.Name));
        }

        return originProperty!;
    }

    public string OriginExpression(string propertyName, OriginAttribute origin,
        DialectExpressionSelector expressionSelector, string aliasPrefix, List<Attribute> extraJoins)
    {
        if (aliasPrefix.Length >= 1000)
            throw new OriginRecursionException();

        var org = GetOriginProperty(propertyName, expressionSelector);
        var originProperty = org.Item1;

        var joinAlias = GetJoinAlias(origin);
        if (aliasPrefix.Length == 0)
            aliasPrefix = joinAlias;
        else
            aliasPrefix = aliasPrefix + "_" + joinAlias;

        var columnAttr = originProperty.GetPropertyAttribute<ColumnAttribute>();
        if (columnAttr != null)
            return aliasPrefix + "." + SqlSyntax.AutoBracket(columnAttr.Name, expressionSelector.Dialect);
        else
        {
            var originDictionary = GetPropertyDictionary(org.Item2, userEntityOptions);

            var expressionAttr = originProperty.GetPropertyAttributes<BaseExpressionAttribute>();
            if (expressionAttr.Any())
            {
                var expression = expressionSelector.GetBestMatch(expressionAttr, 
                    x => x is ExpressionAttribute exp ? exp.Dialect : null);
                return originDictionary.PrefixAliases(expression!.ToString(expressionSelector.Dialect), aliasPrefix,
                    expressionSelector, extraJoins)!;
            }
            else
            {
                var originOrigin = originProperty.GetPropertyAttribute<OriginAttribute>();
                if (originOrigin != null)
                {
                    originDictionary.PrefixAliases(GetJoinAlias(originOrigin) + ".Dummy", aliasPrefix, expressionSelector, extraJoins);
                    return originDictionary.OriginExpression(originProperty.Name, originOrigin, expressionSelector, aliasPrefix, extraJoins);
                }
                else
                    return aliasPrefix + "." + SqlSyntax.AutoBracket(originProperty.Name, expressionSelector.Dialect);
            }
        }
    }

    public TAttr? OriginAttribute<TAttr>(string propertyName, 
        DialectExpressionSelector expressionSelector, int recursion = 0)
        where TAttr : Attribute
    {
        if (recursion++ > 1000)
            throw new OriginRecursionException();

        var org = GetOriginProperty(propertyName, expressionSelector);
        var originProperty = org.Item1;

        var attr = originProperty.GetPropertyAttribute<TAttr>();
        if (attr != null)
            return attr;

        var originOrigin = originProperty.GetPropertyAttribute<OriginAttribute>();
        if (originOrigin != null)
        {
            var originDictionary = GetPropertyDictionary(org.Item2, userEntityOptions);
            return originDictionary.OriginAttribute<TAttr>(originProperty.Name, expressionSelector, recursion + 1);
        }

        return null;
    }

    /// <summary>
    /// Gets the property that a joined property comes from, and the one that one comes from, if it is joined too, etc.
    /// </summary>
    public IReadOnlyList<PropertyInfo> OriginProperties(string propertyName, DialectExpressionSelector expressionSelector)
    {
        var result = new List<PropertyInfo>();
        var dictionary = this;
        while (true)
        {
            if (result.Count > 1000)
                throw new OriginRecursionException();

            var (property, type) = dictionary.GetOriginProperty(propertyName, expressionSelector);
            result.Add(property);
            if (property.GetPropertyAttribute<OriginAttribute>() is null)
                return result;

            dictionary = GetPropertyDictionary(type, userEntityOptions);
            propertyName = property.Name;
        }
    }

    /// <summary>
    /// Gets the read permission of the source of a joined property, which is the one that the field of the source has: its own
    /// one, or the ones of the source row for its fields, and of the source of the source, if it is also a joined one.
    /// </summary>
    /// <param name="propertyName">The property</param>
    /// <param name="expressionSelector">The expression selector</param>
    /// <param name="recursion">The number of the rows that are passed</param>
    /// <returns>The permission, or null if there is none, or it is ignored</returns>
    public string? OriginReadPermission(string propertyName, DialectExpressionSelector expressionSelector, int recursion = 0)
    {
        if (recursion > 1000)
            throw new OriginRecursionException();

        if (!originAttrByPropertyName.TryGetValue(propertyName, out var origin) || origin.IgnoreReadPermission)
            return null;

        var (property, type) = GetOriginProperty(propertyName, expressionSelector);
        if (property.GetPropertyAttribute<ReadPermissionAttribute>() is { } own)
            return own.Permission;

        var source = GetPropertyDictionary(type, userEntityOptions);
        return RowFieldsBase.CombineReadPermissions(source.FieldReadPermission(property),
            source.OriginReadPermission(property.Name, expressionSelector, recursion + 1));
    }

    /// <summary>
    /// Gets the permission that the row has for its fields, if it is for a property too.
    /// </summary>
    private string? FieldReadPermission(PropertyInfo property)
    {
        var attribute = rowType.GetCustomAttribute<FieldReadPermissionAttribute>();
        return attribute is null || (!attribute.ApplyToLookups && IsLookup(property)) ? null : attribute.Permission;
    }

    // the same ones as the fields with IsLookup, which may not be ready yet
    private bool IsLookup(PropertyInfo property)
    {
        if (has<LookupIncludeAttribute>(property) || has<IdPropertyAttribute>(property) || has<NamePropertyAttribute>(property))
            return true;

        if (propertyByName.Values.Any(has<IdPropertyAttribute>))
            return false;

        var ids = propertyByName.Values.Where(has<IdentityAttribute>).ToList();
        if (ids.Count != 1)
            ids = [.. propertyByName.Values.Where(has<PrimaryKeyAttribute>)];
        return ids.Count == 1 && ids[0].Name == property.Name;

        static bool has<TAttr>(PropertyInfo property) where TAttr : Attribute =>
            property.GetPropertyAttribute<TAttr>() is not null;
    }

    public DisplayNameAttribute OriginDisplayName(string propertyName, OriginAttribute origin,
        DialectExpressionSelector expressionSelector, int recursion = 0)
    {
        if (recursion++ > 1000)
            throw new OriginRecursionException();

        DisplayNameAttribute? attr;
        string prefix = "";
        var joinAlias = GetJoinAlias(origin);

        if (joinPropertyByAlias.TryGetValue(joinAlias, out var propJoin))
        {
            if (propJoin.join.TitlePrefix != null)
                prefix = propJoin.join.TitlePrefix;
            else
            {
                attr = propertyByName[propJoin.propertyName].GetPropertyAttribute<DisplayNameAttribute>();
                if (attr is not null && !string.IsNullOrEmpty(attr.DisplayName) &&
                    (attr is DisplayTextAttribute ||
                    !LocalText.IsLocalTextKeyCandidate(attr.DisplayName, uiKeyOnly: true)))
                    prefix = attr.DisplayName;
                else
                    prefix = propJoin.propertyName;
            }
        }
        else if (GetRowJoin(joinAlias, expressionSelector)?.TitlePrefix is { } titlePrefix)
        {
            prefix = titlePrefix;
        }

        string addPrefix(string? s)
        {
            if (string.IsNullOrEmpty(s))
                return "";

            if (string.IsNullOrEmpty(prefix) || s == prefix || s.StartsWith(prefix + " ", StringComparison.Ordinal))
                return s;

            return prefix + " " + s;
        }

        var org = GetOriginProperty(propertyName, expressionSelector);
        var originProperty = org.Item1;

        attr = originProperty.GetPropertyAttribute<DisplayNameAttribute>();
        if (attr is DisplayTextAttribute displayText)
        {
            if (string.IsNullOrEmpty(displayText.DisplayName))
            {
                if (string.IsNullOrEmpty(prefix) && !string.IsNullOrEmpty(displayText.TextKey))
                    return displayText;

                return new DisplayTextAttribute(addPrefix(originProperty.Name));
            }

            var name = addPrefix(displayText.DisplayName);
            return name == displayText.DisplayName &&
                !string.IsNullOrEmpty(displayText.TextKey) ? displayText :
                new DisplayTextAttribute(name);
        }

        if (attr != null)
        {
            var name = attr.DisplayName;
            if (LocalText.IsLocalTextKeyCandidate(name, uiKeyOnly: true))
                return new DisplayTextAttribute(addPrefix(originProperty.Name));

            var prefixedName = addPrefix(name);
            return prefixedName == name ? new DisplayNameAttribute(name) :
                new DisplayTextAttribute(prefixedName);
        }

        var originOrigin = originProperty.GetPropertyAttribute<OriginAttribute>();
        if (originOrigin != null)
        {
            var originDictionary = GetPropertyDictionary(org.Item2, userEntityOptions);
            var nestedDisplay = originDictionary.OriginDisplayName(originProperty.Name,
                originOrigin, expressionSelector);
            var name = nestedDisplay.DisplayName;
            if (string.IsNullOrEmpty(name))
            {
                if (string.IsNullOrEmpty(prefix) &&
                    nestedDisplay is DisplayTextAttribute nestedText &&
                    !string.IsNullOrEmpty(nestedText.TextKey))
                    return nestedDisplay;

                return new DisplayTextAttribute(addPrefix(originProperty.Name));
            }

            var prefixedName = addPrefix(name);
            if (prefixedName == name)
                return nestedDisplay;

            return new DisplayTextAttribute(prefixedName);
        }

        return new DisplayTextAttribute(addPrefix(originProperty.Name));
    }

    internal string? PrefixAliases(string expression, string alias,
        DialectExpressionSelector expressionSelector, List<Attribute> extraJoins)
    {
        if (string.IsNullOrWhiteSpace(expression))
            return expression;

        if (string.IsNullOrWhiteSpace(alias))
            throw new ArgumentNullException(nameof(alias));

        var aliasPrefix = alias + "_";

        var mappedJoins = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        Func<string, string>? mapAlias = null;

        string? mapExpression(string? x)
        {
            if (x == null)
                return null;

            return JoinAliasLocator.ReplaceAliases(x, mapAlias!);
        }

        mapAlias = x =>
        {
            if (x == "t0" || x == "T0")
                return alias;

            if (mappedJoins.TryGetValue(x, out var mappedAlias))
                return mappedAlias;

            if (joinPropertyByAlias.TryGetValue(x, out var propJoin))
            {
                var propertyInfo = propertyByName[propJoin.propertyName];
                string leftExpression;
                // the one of the join, as the expressions can have it in another case
                var newAlias = aliasPrefix + propJoin.join.Alias;
                var columnAttr = propertyInfo.GetPropertyAttribute<ColumnAttribute>();
                if (columnAttr != null)
                    leftExpression = alias + "." + SqlSyntax.AutoBracket(columnAttr.Name, expressionSelector.Dialect);
                else
                {
                    var expressionAttr = propertyInfo.GetPropertyAttributes<BaseExpressionAttribute>();
                    var expression = expressionSelector.GetBestMatch(expressionAttr,
                        x => x is ExpressionAttribute exp ? exp.Dialect : null);
                    if (expression != null)
                        leftExpression = mapExpression(expression.ToString(expressionSelector.Dialect))!;
                    else
                    {
                        var origin = propertyInfo.GetPropertyAttribute<OriginAttribute>();
                        if (origin != null)
                            leftExpression = OriginExpression(propertyInfo.Name, origin, expressionSelector, alias, extraJoins);
                        else
                            leftExpression = alias + "." + SqlSyntax.AutoBracket(propertyInfo.Name, expressionSelector.Dialect);
                    }
                }

                ISqlJoin srcJoin = propJoin.join;
                var fkAttr = expressionSelector.GetBestMatch(propJoin.foreignKeys, x => x.Dialect);
                var fkAttrTable = fkAttr is UserIdJoinKeyAttribute ? userEntityOptions?.TableName ?? "Users" : fkAttr!.Table;
                var fkAttrField = fkAttr is UserIdJoinKeyAttribute ? userEntityOptions?.IdColumnName ?? "UserId" : fkAttr!.Field;
                var criteriax = leftExpression + " = " + newAlias + "." + SqlSyntax.AutoBracket(fkAttrField, expressionSelector.Dialect);

                var frgTable = fkAttrTable ??
                    expressionSelector.GetBestMatch(((fkAttr is UserIdJoinKeyAttribute ? userEntityOptions?.RowType : null) ?? fkAttr.RowType!)
                        .GetCustomAttributes<TableNameAttribute>(), x => x.Dialect)?.Name!;

                if (srcJoin is LeftJoinAttribute)
                    srcJoin = new LeftJoinAttribute(newAlias, frgTable, criteriax);
                else if (srcJoin is InnerJoinAttribute)
                    srcJoin = new InnerJoinAttribute(newAlias, frgTable, criteriax);
                else
                    throw ArgumentExceptions.OutOfRange(srcJoin, "joinType");

                srcJoin.RowType = (fkAttr is UserIdJoinKeyAttribute ? userEntityOptions?.RowType : null) ?? fkAttr.RowType ?? propJoin.join.RowType;
                mappedJoins[x] = newAlias;
                AddExtraJoin(extraJoins, srcJoin);
                return newAlias;
            }

            if (GetRowJoin(x, expressionSelector) is { } sqlJoin)
            {
                var newAlias = aliasPrefix + sqlJoin.Alias;
                // the criteria normally has the alias of the join itself, while the same alias
                // in the query of an outer apply can only be one of its own tables
                mappedJoins[x] = sqlJoin is OuterApplyAttribute ? x : newAlias;
                var mappedCriteria = mapExpression(sqlJoin.OnCriteria)!;
                mappedJoins[x] = newAlias;
                var rowType = sqlJoin.RowType;

                if (sqlJoin is LeftJoinAttribute lja)
                    sqlJoin = new LeftJoinAttribute(newAlias, lja!.ToTable!, mappedCriteria);
                else
                {
                    if (sqlJoin is InnerJoinAttribute ija)
                    {
                        sqlJoin = new InnerJoinAttribute(newAlias, ija!.ToTable!, mappedCriteria);
                    }
                    else
                    {
                        if (sqlJoin is OuterApplyAttribute oaa)
                            sqlJoin = new OuterApplyAttribute(newAlias, mappedCriteria);
                    }
                }

                sqlJoin.RowType = rowType;
                AddExtraJoin(extraJoins, sqlJoin);
                return newAlias;
            }

            return x;
        };

        return mapExpression(expression);
    }

    private static void AddExtraJoin(List<Attribute> extraJoins, ISqlJoin join)
    {
        // several fields can come through the same join
        if (extraJoins.OfType<ISqlJoin>().Any(x => x.GetType() == join.GetType() &&
            string.IsNullOrEmpty(x.Dialect) &&
            string.Equals(x.Alias, join.Alias, StringComparison.OrdinalIgnoreCase) &&
            x.ToTable == join.ToTable &&
            x.OnCriteria == join.OnCriteria))
            return;

        extraJoins.Add((Attribute)join);
    }
}

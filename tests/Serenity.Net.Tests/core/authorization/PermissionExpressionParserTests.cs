namespace Serenity.Services;

public class PermissionExpressionParserTests
{
    private bool HasPermission(string permission)
    {
        return permission != null && permission.Contains('1', StringComparison.CurrentCulture);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Sales")]
    [InlineData("Sales View")]
    [InlineData("Sales:View|Reports:View")]
    [InlineData("(A|B)&!C")]
    [InlineData("!A")]
    [InlineData("A & B")]
    [InlineData("!(A|B)")]
    [InlineData("?")]
    [InlineData("*|A")]
    [InlineData("((A))")]
    [InlineData("!!A")]
    public void IsValid_ReturnsTrue_ForAKeyOrAnExpressionThatCanBeChecked(string? permission)
    {
        Assert.True(PermissionExpressionParser.IsValid(permission));
    }

    [Theory]
    [InlineData("Sales|")]
    [InlineData("|Sales")]
    [InlineData("(Sales")]
    [InlineData("Sales)")]
    [InlineData("Sales View|Reports")]
    [InlineData("A&&B")]
    [InlineData("()")]
    [InlineData("!")]
    [InlineData("A(B)")]
    [InlineData("A&|B")]
    [InlineData("&")]
    public void IsValid_ReturnsFalse_ForAnExpressionThatCantBeChecked(string permission)
    {
        Assert.False(PermissionExpressionParser.IsValid(permission));
        Assert.Throws<InvalidOperationException>(() => PermissionExpressionParser.HasPermission(permission, _ => true));
    }

    [Theory]
    [InlineData("A!")]
    [InlineData("A B&")]
    [InlineData("A B|")]
    [InlineData("(A)!")]
    [InlineData("A(!)")]
    public void IsValid_ReturnsFalse_ForAnExpressionWithAMisplacedOperator(string permission)
    {
        Assert.False(PermissionExpressionParser.IsValid(permission));
    }

    [Theory]
    [InlineData("1", true)]
    [InlineData("0", false)]
    [InlineData("!1", false)]
    [InlineData("!0", true)]
    [InlineData("0&0", false)]
    [InlineData("0&1", false)]
    [InlineData("1&0", false)]
    [InlineData("1&1", true)]
    [InlineData("0|0", false)]
    [InlineData("0|1", true)]
    [InlineData("1|0", true)]
    [InlineData("1|1", true)]
    [InlineData("!0&0", false)]
    [InlineData("0&!0", false)]
    [InlineData("!0&!0", true)]
    [InlineData("!0&1", true)]
    [InlineData("0&!1", false)]
    [InlineData("!0&!1", false)]
    [InlineData("!1&0", false)]
    [InlineData("!1&!0", false)]
    [InlineData("1&!0", true)]
    [InlineData("!1&1", false)]
    [InlineData("!1&!1", false)]
    [InlineData("1&!1", false)]
    [InlineData("!0|0", true)]
    [InlineData("!0|!0", true)]
    [InlineData("0|!0", true)]
    [InlineData("!0|1", true)]
    [InlineData("!0|!1", true)]
    [InlineData("0|!1", false)]
    [InlineData("!1|0", false)]
    [InlineData("!1|!0", true)]
    [InlineData("1|!0", true)]
    [InlineData("!1|1", true)]
    [InlineData("!1|!1", false)]
    [InlineData("1|!1", true)]
    [InlineData("(1)", true)]
    [InlineData("(0)", false)]
    [InlineData("(1|1)", true)]
    [InlineData("(1|0)", true)]
    [InlineData("(1&0)", false)]
    [InlineData("1 | 1 & !1", true)]
    [InlineData("(1 | 1) & !1", false)]
    [InlineData("!(0 | 0) & !1", false)]
    [InlineData("(1 | !0) & !1 | !(0 & 0)", true)]
    [InlineData("(1 | !0) & !1 | (!(0 & 0) & 0)", false)]
    [InlineData("(!0 | (1 | !0) & !1 | (!(0 & 0) & 0))", true)]
    [InlineData("(!(!0 | (1 | !0) & !1 | (!(0 & 0) & 0)))", false)]
    public void Evaluate_Expressions(string expression, bool expected)
    {
        var tokens = PermissionExpressionParser.Tokenize(expression);
        var rpn = PermissionExpressionParser.ShuntingYard(tokens);
        var actual = PermissionExpressionParser.Evaluate(rpn, HasPermission);
        if (expected)
            Assert.True(actual);
        else
            Assert.False(actual);
    }

    [Theory]
    [InlineData("!")]
    [InlineData("&")]
    [InlineData("|")]
    [InlineData(" ")]
    [InlineData("(")]
    [InlineData(")")]
    [InlineData("!:&")]
    [InlineData("A !! B")]
    [InlineData("A B")]
    [InlineData("A && B")]
    [InlineData("(&) | B & ||")]
    public void Evaluate_InvalidExpressionThrows(string expression)
    {
        var tokens = PermissionExpressionParser.Tokenize(expression);
        var rpn = PermissionExpressionParser.ShuntingYard(tokens);
        Assert.Throws<InvalidOperationException>(() =>
        {
            PermissionExpressionParser.Evaluate(rpn, HasPermission);
        });
    }

    [Fact]
    public void Tokenize_ThrowsArgumentNullException_ForNullExpression()
    {
        Assert.Throws<ArgumentNullException>(() => PermissionExpressionParser.Tokenize(null).ToList());
    }

    [Fact]
    public void ShuntingYard_ThrowsArgumentNullException_ForNullTokens()
    {
        Assert.Throws<ArgumentNullException>(() => PermissionExpressionParser.ShuntingYard(null).ToList());
    }

    [Fact]
    public void Evaluate_ThrowsArgumentNullException_ForNullRpnTokens()
    {
        Assert.Throws<ArgumentNullException>(() => PermissionExpressionParser.Evaluate(null, HasPermission));
    }

    [Fact]
    public void Evaluate_ThrowsArgumentNullException_ForNullHasPermission()
    {
        var tokens = PermissionExpressionParser.Tokenize("A");
        var rpn = PermissionExpressionParser.ShuntingYard(tokens);
        Assert.Throws<ArgumentNullException>(() => PermissionExpressionParser.Evaluate(rpn, null));
    }

    [Theory]
    [InlineData("A", false)]
    [InlineData("Module:Permission", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    [InlineData("A|B", true)]
    [InlineData("A&B", true)]
    [InlineData("!A", true)]
    [InlineData("(A)", true)]
    public void IsExpression_Detects_Operators(string? permission, bool expected)
    {
        Assert.Equal(expected, PermissionExpressionParser.IsExpression(permission));
    }

    [Fact]
    public void HasPermission_Passes_Single_Key_As_Is()
    {
        var checkedKeys = new List<string>();
        Assert.True(PermissionExpressionParser.HasPermission("Module:Key", x => { checkedKeys.Add(x); return true; }));
        Assert.Equal(["Module:Key"], checkedKeys);
    }

    [Fact]
    public void HasPermission_Evaluates_Expression_Per_Key()
    {
        var checkedKeys = new List<string>();
        bool hasKey(string key)
        {
            checkedKeys.Add(key);
            return key == "B";
        }

        Assert.True(PermissionExpressionParser.HasPermission("A|B", hasKey));
        Assert.Contains("A", checkedKeys);
        Assert.Contains("B", checkedKeys);
        Assert.DoesNotContain("A|B", checkedKeys);
        Assert.False(PermissionExpressionParser.HasPermission("A&B", hasKey));
        // a cached expression gives the same result
        Assert.True(PermissionExpressionParser.HasPermission("A|B", hasKey));
    }

    [Fact]
    public void HasPermission_Throws_For_Null_Key_Check()
    {
        Assert.Throws<ArgumentNullException>(() => PermissionExpressionParser.HasPermission("A", null));
    }

    [Theory]
    [InlineData("A|")]
    [InlineData("|")]
    [InlineData("A&&B")]
    [InlineData("!")]
    [InlineData("(A")]
    [InlineData("A)")]
    public void HasPermission_Throws_With_Expression_For_Malformed_Expression(string permission)
    {
        var exception = Assert.Throws<InvalidOperationException>(() =>
            PermissionExpressionParser.HasPermission(permission, _ => true));
        Assert.Contains("'" + permission + "'", exception.Message, StringComparison.Ordinal);

        // the same message on a second call, e.g. when a parsed expression is cached
        exception = Assert.Throws<InvalidOperationException>(() =>
            PermissionExpressionParser.HasPermission(permission, _ => true));
        Assert.Contains("'" + permission + "'", exception.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void HasPermission_Passes_Null_Or_Empty_Permission_To_Key_Check(string? permission)
    {
        var checkedKeys = new List<string>();
        Assert.False(PermissionExpressionParser.HasPermission(permission, x => { checkedKeys.Add(x); return false; }));
        Assert.Equal([permission], checkedKeys);
    }

    [Theory]
    [InlineData("!!A", true)]
    [InlineData("!!B", false)]
    [InlineData("!!!A", false)]
    [InlineData("A&!!A", true)]
    [InlineData("B|!!A&!B", true)]
    public void HasPermission_SupportsARepeatedNot(string expression, bool expected)
    {
        Assert.Equal(expected, PermissionExpressionParser.HasPermission(expression, key => key == "A"));
    }

    [Theory]
    [InlineData("My Key|A")]
    [InlineData("A|!My Key")]
    public void HasPermission_TellsAboutAKeyWithASpaceInAnExpression(string expression)
    {
        var ex = Assert.Throws<InvalidOperationException>(() =>
            PermissionExpressionParser.HasPermission(expression, _ => true));

        Assert.Contains($"'{expression}'", ex.Message);
        Assert.Contains("no operator between 'My' and 'Key'", ex.Message);
    }

    [Theory]
    [InlineData("\"My Key\"|Other", "My Key", true)]
    [InlineData("\"My Key\"|Other", "My", false)]
    [InlineData("Other & \"My Key\"", "My Key", false)]
    [InlineData("!\"My Key\"", "My Key", false)]
    [InlineData("(\"Role:Sales (EU)\"&!Other)", "Role:Sales (EU)", true)]
    [InlineData("A\"B|Other", "A\"B", true)]
    public void HasPermission_Reads_A_Key_In_Double_Quotes_As_It_Is(string expression, string key, bool expected)
    {
        Assert.Equal(expected, PermissionExpressionParser.HasPermission(expression, x => x == key));
        Assert.True(PermissionExpressionParser.IsValid(expression));
    }

    [Theory]
    [InlineData("A:B", "A:B")]
    [InlineData("My Key", "\"My Key\"")]
    [InlineData("A|B", "(A|B)")]
    public void ToOperand_Makes_A_Permission_Ready_For_An_Expression(string permission, string expected)
    {
        Assert.Equal(expected, PermissionExpressionParser.ToOperand(permission));
        Assert.Throws<ArgumentNullException>(() => PermissionExpressionParser.ToOperand(null!));
    }

    [Fact]
    public void HasPermission_Keeps_A_Limited_Number_Of_Parsed_Expressions_And_No_Long_One()
    {
        static bool isKept(string expression)
        {
            Assert.True(PermissionExpressionParser.HasPermission(expression, x => x == "Yes"));
            var before = GC.GetAllocatedBytesForCurrentThread();
            Assert.True(PermissionExpressionParser.HasPermission(expression, x => x == "Yes"));
            // parsing it again creates its tokens again
            return GC.GetAllocatedBytesForCurrentThread() - before < 300;
        }

        Assert.False(isKept(string.Concat(Enumerable.Repeat("No|", 1000)) + "Yes"));
        Assert.InRange(Enumerable.Range(1, 1500).Count(i => isKept($"No{i}|Yes")), 1, 1000);
    }
}
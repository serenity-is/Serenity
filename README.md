<p align="center">
  <img src="build/assets/package-icon.png" width="96" height="96" alt="Serenity" />
</p>

<h1 align="center">Serenity</h1>

<p align="center">
  <strong>Business apps, made simple with ASP.NET Core and TypeScript.</strong><br />
  Describe a table, generate its services and pages, and shape them with attributes.
</p>

<p align="center">
  <a href="https://github.com/serenity-is/Serenity/actions/workflows/test.yml"><img alt="Build status" src="https://github.com/serenity-is/Serenity/actions/workflows/test.yml/badge.svg" /></a>
  <a href="https://www.nuget.org/packages/Serenity.Net.Core/"><img alt="NuGet" src="https://img.shields.io/nuget/v/Serenity.Net.Core?label=NuGet&logo=nuget" /></a>
  <a href="https://www.npmjs.com/package/@serenity-is/corelib"><img alt="npm" src="https://img.shields.io/npm/v/@serenity-is/corelib?label=npm&logo=npm" /></a>
  <a href="https://github.com/serenity-is/Serenity/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/serenity-is/Serenity?color=yellow" /></a>
  <a href="LICENSE.md"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg" /></a>
  <a href="https://deepwiki.com/serenity-is/Serenity"><img alt="Ask DeepWiki" src="https://img.shields.io/badge/ask-deepwiki-blue" /></a>
</p>

<p align="center">
  <a href="#quickstart"><b>Quickstart</b></a> ·
  <a href="https://demo.serenity.is"><b>Live demo</b></a> ·
  <a href="https://serenity.is/docs">Documentation</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://serenity.is/blog/">Blog</a> ·
  <a href="https://github.com/serenity-is/Serenity/discussions">Discussions</a>
</p>

<p align="center">
  <a href="https://demo.serenity.is">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="build/assets/serenity-demo-still.webp" />
      <img src="build/assets/serenity-demo.webp" width="100%" alt="A movie list built with Serenity: a migration describes the table, sergen generates the model, services and pages, the application runs, and one attribute at a time adds a search, a dropdown and a filter" />
    </picture>
  </a>
</p>

Serenity is a full-stack application platform for data-centric business software: the kind made of tables, lists, filters, forms, permissions and reports. The database access, the services and the user interface all read the same C# definitions, so you describe a field once and the list, the form, the validation and the API follow.

It is free and open source, and it comes with **Serene**, an application template that already has sign-in, users, roles, permissions and translations.

## Quickstart

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download), [Node.js 24 LTS](https://nodejs.org/) and a SQL Server. Use Visual Studio 2026 (18.8+), VS Code or just the command line.

```bash
# install the template
dotnet new install Serene.Templates

# create an application
dotnet new serene -n MyApp
cd MyApp/MyApp.Web

# install the client packages and run
npm install
dotnet run
```

Open the address printed in the console, usually `http://localhost:5000`, and sign in as `admin` with the password `serenity`. Change it before you put the application online.

> [!NOTE]
> The application creates its databases when it starts. By default they are in SQL Server LocalDB, which comes with Visual Studio. For another server, or on Linux and macOS, change the connection strings in `appsettings.json` first.

> [!TIP]
> To start from Visual Studio instead, install the [Serene extension](https://marketplace.visualstudio.com/items?itemName=VolkanCeylan.SereneSerenityApplicationTemplate) and pick **Serene** in the New Project dialog. Use either the extension or `dotnet new`, not both: Visual Studio may pick the older one.

Then follow the [movie database tutorial](https://serenity.is/docs/tutorials/movies/00-introduction). It builds the application of the video above, step by step.

## How it works

```mermaid
flowchart LR
    M["Migration"] --> DB[("Database")] --> S["sergen<br/>code generator"]
    S --> R["Row, columns, form<br/>C#"]
    S --> H["Endpoint, handlers<br/>C#"]
    S --> P["Page, grid, dialog<br/>TypeScript"]
    R -. "types, generated on build" .-> P
```

**1. Describe the table** in a migration, and run the application to create it.

**2. Generate the code** with `dotnet sergen g`. You get ordinary C# and TypeScript files in your project, yours to change.

**3. Shape it with attributes.** The row has everything the list, the form and the services need to know about a field:

```csharp
[ConnectionKey("Default"), Module("MovieDB"), TableName("Movie")]
[DisplayText("Movies"), InstanceName("Movie")]
[ReadPermission("Movies:View"), ModifyPermission("Movies:Modify")]
public sealed class MovieRow : Row<MovieRow.RowFields>, IIdRow, INameRow
{
    // required, searched by the search box, and the name of the record
    [DisplayText("Title"), Size(200), NotNull, QuickSearch, NameProperty]
    public string? Title { get => fields.Title[this]; set => fields.Title[this] = value; }

    // a dropdown of genres in the form
    [DisplayText("Genre"), ForeignKey(typeof(GenreRow)), LeftJoin(jGenre)]
    [LookupEditor(typeof(GenreRow))]
    public int? GenreId { get => fields.GenreId[this]; set => fields.GenreId[this] = value; }

    // joined only when it is asked for, e.g. by a column of the list
    [DisplayText("Genre"), Origin(jGenre, nameof(GenreRow.Name))]
    public string? GenreName { get => fields.GenreName[this]; set => fields.GenreName[this] = value; }

    // ...
}
```

The columns of the list only say what is special about them:

```csharp
[ColumnsScript("MovieDB.Movie"), BasedOnRow(typeof(MovieRow), CheckNames = true)]
public class MovieColumns
{
    [EditLink, Width(250)]
    public string? Title { get; set; }

    [QuickFilter, Width(120)]   // a filter above the list, with the genres
    public string? GenreName { get; set; }
}
```

**4. Write code where you need it.** When an attribute isn't enough, override a method of the generated grid, dialog or request handler. The TypeScript types of your rows, forms and services are generated from C# on every build, so a renamed field is a build error and not a surprise at run time.

## What's included

| Area | What you get |
| --- | --- |
| **Lists and forms** | Sorting, paging, quick search, quick filters, a filter editor, grouping and frozen columns. Dialogs and forms with validation and a wide set of editors: lookups, dates, numbers, rich text, images and files. |
| **Services** | List, retrieve, save and delete handlers with transactions, validation and unique checks. Master/detail and many-to-many records are saved with one attribute. |
| **Security** | Permissions for pages, services, records and single fields. Users, roles and permission screens are in the template. |
| **Data** | A small ORM with a fluent SQL builder, migrations, soft delete, change logs and localized fields. Dapper is there when you want plain SQL. |
| **Databases** | SQL Server, PostgreSQL, MySQL, Oracle, SQLite and Firebird. |
| **Reports and export** | Export lists to Excel and PDF, and turn HTML reports into PDF. |
| **Languages** | Translated texts with a page to edit them, and right-to-left layouts. |
| **Hosting** | One ASP.NET Core application. There is no separate front end to build, deploy and keep in sync. |

## Serene and StartSharp

**Serene** is the free application template of this repository, under the MIT license. It has everything in the table above, with the Northwind and Basic Samples demos as an option. The [quickstart](#quickstart) creates a Serene application.

**[StartSharp](https://serenity.is/docs/startsharp/README)** is the commercial template. It adds dashboards, light and dark themes, a query bar, notes and mentions, history and audit log pages, meetings, a work log, a data explorer, an AI assistant and more, with support from the Serenity team. See [serenity.is](https://serenity.is) for the editions.

Both are built on the packages of this repository. The [live demo](https://demo.serenity.is) runs StartSharp, so it also shows its premium features.

## Documentation

- [**Developer guide**](https://serenity.is/docs): concepts, tutorials and reference
- [**Getting started**](https://serenity.is/docs/getting_started/README): prerequisites and ways to install
- [**Tutorials**](https://serenity.is/docs/tutorials/readme): the movie database and others
- [**Changelog**](CHANGELOG.md): what changed in every release
- [**DeepWiki**](https://deepwiki.com/serenity-is/Serenity): ask questions about the code

Related projects: [SleekGrid](https://github.com/serenity-is/sleekgrid), the grid behind the lists · [DomWise](https://www.npmjs.com/package/@serenity-is/domwise), JSX without a virtual DOM · [Serenity Developer Tools](https://github.com/serenity-is/devtools), a Chrome extension that shows the widgets of a page

<details>
<summary><b>Videos from the community</b> (some are for older versions)</summary>

- [Starting point videos](https://www.youtube.com/channel/UCHGyxXj-vI32YaRs0v3HvKw) by @sayuga
- [Serenity Application Framework](https://www.youtube.com/c/SerenityApplicationFramework) by @samdubey
- [Introduction to Serene](https://www.youtube.com/watch?v=_AqRl_U_gcw) by @samdubey
- [Movie tutorial](https://www.youtube.com/playlist?list=PLMr_-cvwVIMWBsgWWUYdbHxBHPrOSzWVf)
- [Continuous deployment on Azure](https://www.youtube.com/watch?v=tcywhS9k9Wc) by @samdubey
- [Videos in Arabic](https://www.youtube.com/watch?v=op15-Q2TDjg) by @MohamedEbrahimSaad

</details>

## Community and contributing

Serenity has been in active development since 2012 and is used in production by teams around the world.

- **Questions and ideas:** [Discussions](https://github.com/serenity-is/Serenity/discussions)
- **Bugs:** [Issues](https://github.com/serenity-is/Serenity/issues)
- **Pull requests** are welcome: fixes, tests, samples and docs. Please read the [Code of Conduct](.github/CODE_OF_CONDUCT.md) first.
- If you like Serenity, a star helps others find it.

To build the framework itself you also need [pnpm](https://pnpm.io/installation):

```bash
pnpm install && pnpm all     # build, type check and test the TypeScript packages
dotnet build Serenity.slnx   # build the .NET side
```

<details>
<summary><b>What is in this repository</b></summary>

| Path | Contents |
| --- | --- |
| `src/` | The framework: core, services, web, the sergen code generator and the TypeScript parser |
| `packages/` | The npm packages: `corelib`, `domwise`, `sleekgrid`, `tsbuild` and others |
| `common-features/` | Shared features (`Serenity.Extensions`) and the Northwind and Basic Samples demos |
| `serene/` | The Serene template and its Visual Studio extension |
| `tests/` | Tests of the framework and the code generator |
| `docs/` | Release notes |

</details>

## License and support

Serenity and Serene are free and open source under the [MIT license](LICENSE.md), also for commercial and closed source applications.

StartSharp, support packages and custom development are available from the Serenity team. See [serenity.is](https://serenity.is) or write to [sales@serenity.is](mailto:sales@serenity.is).

#if IsTemplateBuild
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Xml.Linq;
using YamlDotNet.Serialization;

namespace Build;

public static partial class Shared
{
    public static partial class Targets
    {
        public static void PatchPackageJsonCopy()
        {
            Directory.CreateDirectory(PackagePatchFolder);

            var content = File.ReadAllText(PackageJsonFile);
            var root = JObject.Parse(content);
            var dependencies = (JObject)root["dependencies"];
            var devDependencies = (JObject)root["devDependencies"];
            var scripts = (JObject)root["scripts"];

            static string patchVersion(string package, string dependency = null)
            {
                var json = JObject.Parse(File.ReadAllText(Path.Combine(Root, "Serenity", "packages", package, "package.json")));
                return (dependency == null ? json?["version"] : json["dependencies"]?[dependency])?.Value<string>();
            }

            static bool shouldFixDependencyVersion(string version)
            {
                return
                    version != null &&
                    (version.StartsWith("file:") ||
                     version.StartsWith("../") ||
                     version.StartsWith("workspace:") ||
                     version.StartsWith("catalog:"));
            }

            var tsbuildVer = IsPatch ? patchVersion("tsbuild") : GetLatestNpmPackageVersion("@serenity-is/tsbuild");
            if (!shouldFixDependencyVersion(devDependencies["@serenity-is/tsbuild"]?.Value<string>()))
                devDependencies["@serenity-is/tsbuild"] = tsbuildVer;

            File.WriteAllText(PackageJsonFile, root.ToString().Replace("\r", ""));

            devDependencies["@serenity-is/tsbuild"] = tsbuildVer;
            devDependencies.Remove("test-utils");

            PnpmWorkspaceYaml workspaceYaml = null;
            PnpmWorkspaceYaml workspaceYamlSerenity = null;
            string workspaceFile = IsStartSharp ? Path.Combine(Root, "pnpm-workspace.yaml") : Path.Combine(Root, "..", "pnpm-workspace.yaml");
            string workspaceFileSerenity = IsStartSharp ? Path.Combine(Root, "Serenity", "pnpm-workspace.yaml") : workspaceFile;

            foreach (var deps in new JObject[] { dependencies, devDependencies })
            {
                foreach (var property in deps.Properties().ToList())
                {
                    string version = property.Value.Value<string>();

                    if (!shouldFixDependencyVersion(version))
                        continue;

                    if (property.Name.StartsWith("@serenity-is/"))
                    {
                        deps[property.Name] = "./node_modules/.dotnet/" + GetPossibleNuGetPackageId(property.Name);
                    }
                    else if (version.StartsWith("catalog:"))
                    {
                        if (workspaceYaml == null)
                        {
                            if (!File.Exists(workspaceFile))
                            {
                                ExitWithError($"File does not exist: {workspaceFile} !");
                                return;
                            }

                            var yaml = File.ReadAllText(workspaceFile);
                            var deserializer = new DeserializerBuilder()
                                .WithNamingConvention(YamlDotNet.Serialization.NamingConventions.NullNamingConvention.Instance)
                                .IgnoreUnmatchedProperties()
                                .Build();
                            workspaceYaml = deserializer.Deserialize<PnpmWorkspaceYaml>(yaml);

                            if (workspaceFileSerenity == workspaceFile)
                                workspaceYamlSerenity = workspaceYaml;
                            else 
                            {
                                yaml = File.ReadAllText(workspaceFileSerenity);
                                workspaceYamlSerenity = deserializer.Deserialize<PnpmWorkspaceYaml>(yaml);
                            }
                        }

                        var catalogName = version["catalog:".Length..];
                        if ((string.IsNullOrEmpty(catalogName) ||
                             workspaceYaml.catalogs?.TryGetValue(catalogName, out var catalog) != true ||
                             catalog?.TryGetValue(property.Name, out var catalogVersion) != true) &&
                             workspaceYaml.catalog?.TryGetValue(property.Name, out catalogVersion) != true)
                        {
                            if (workspaceYamlSerenity is null || 
                                workspaceYamlSerenity == workspaceYaml ||
                                workspaceYamlSerenity.catalogs?.TryGetValue(catalogName, out var catalogSerenity) != true ||
                                catalogSerenity?.TryGetValue(property.Name, out catalogVersion) != true)
                            {
                                Console.WriteLine(Newtonsoft.Json.JsonConvert.SerializeObject(workspaceYaml.catalogs, Newtonsoft.Json.Formatting.Indented));
                                ExitWithError($"Catalog package version not found: {property.Name} for catalog {catalogName} in {workspaceFile}!");
                                return;
                            }
                        }

                        deps[property.Name] = catalogVersion;
                    }
                    else
                    {
                        ExitWithError($"Unsupported package version format: {property.Name} : {version} !");
                        return;
                    }
                }
            }

            scripts.Remove("jest");
            scripts.Remove("test");

            content = root.ToString().Replace("\r", "");
            File.WriteAllText(PackageJsonCopy, content);

            var projectXml = XElement.Parse(File.ReadAllText(ProjectFile));
            NormalizePackageReferences(projectXml, GetPackageVersions(), GetTemplateProperties());
            File.WriteAllText(PackageProjectCopy,
                projectXml.ToString(SaveOptions.OmitDuplicateNamespaces));

            if (File.Exists(PackageJsonCopyLock))
                File.Delete(PackageJsonCopyLock);

            var dotnetDir = Path.Combine(PackagePatchFolder, "node_modules", ".dotnet");
            var dotnetTarget = Path.Combine(Path.GetDirectoryName(PackageJsonFile), "node_modules", ".dotnet");
            if (!Directory.Exists(dotnetDir))
            {
                if (!Directory.Exists(Path.GetDirectoryName(dotnetDir)))
                    Directory.CreateDirectory(Path.GetDirectoryName(dotnetDir));

                if (OperatingSystem.IsWindows())
                {
                    if (StartProcess("cmd.exe", $"/c mklink /J \"{dotnetDir}\" \"{dotnetTarget}\"", PackagePatchFolder) != 0)
                    {
                        ExitWithError($"Could not create directory junction at {dotnetDir}.");
                        return;
                    }
                }
                else
                    Directory.CreateSymbolicLink(dotnetDir, dotnetTarget);
            }

            if (StartProcess("cmd", "/c npm i --ignore-scripts", PackagePatchFolder) != 0)
            {
                Console.Error.WriteLine("Error while npm install at " + PackagePatchFolder);
                Environment.Exit(1);
            }

            WriteInstallScriptApprovals(workspaceFileSerenity, workspaceFile);
        }

        /// <summary>
        /// Approves, in the template's project, the install scripts of the packages that the repos approve with
        /// allowBuilds (e.g. esbuild), as recent npm warns about scripts it was not told to run and pnpm refuses to
        /// install: allowScripts in package.json for npm, allowBuilds in a pnpm-workspace.yaml for pnpm. Only the
        /// packages the project installs are listed, and the entries of the later workspace file win.
        /// </summary>
        private static void WriteInstallScriptApprovals(params string[] workspaceFiles)
        {
            var deserializer = new DeserializerBuilder()
                .WithNamingConvention(YamlDotNet.Serialization.NamingConventions.NullNamingConvention.Instance)
                .IgnoreUnmatchedProperties()
                .Build();

            var approved = new SortedDictionary<string, bool>(StringComparer.Ordinal);
            foreach (var file in workspaceFiles.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                if (!File.Exists(file))
                    continue;

                var yaml = deserializer.Deserialize<PnpmWorkspaceYaml>(File.ReadAllText(file));
                if (yaml?.allowBuilds == null)
                    continue;

                foreach (var pair in yaml.allowBuilds)
                    approved[pair.Key] = string.Equals(pair.Value, "true", StringComparison.OrdinalIgnoreCase);
            }

            // package-lock.json lists every installed package, hoisted or nested, as "node_modules/<name>" paths
            var lockPackages = File.Exists(PackageJsonCopyLock) ?
                JObject.Parse(File.ReadAllText(PackageJsonCopyLock))["packages"] as JObject : null;
            var installed = approved
                .Where(x => x.Value && lockPackages != null && lockPackages.Properties().Any(p =>
                    p.Name == "node_modules/" + x.Key ||
                    p.Name.EndsWith("/node_modules/" + x.Key, StringComparison.Ordinal)))
                .Select(x => x.Key)
                .ToList();

            var root = JObject.Parse(File.ReadAllText(PackageJsonCopy));
            root.Remove("allowScripts");

            var workspaceCopy = PnpmWorkspaceCopy;
            if (installed.Count == 0)
            {
                Console.Error.WriteLine("WARNING: No install script approvals are found in " + string.Join(", ", workspaceFiles) +
                    " for the packages of the template, e.g. esbuild. Its npm install may warn, and pnpm install may fail!");
                if (File.Exists(workspaceCopy))
                    File.Delete(workspaceCopy);
            }
            else
            {
                root["allowScripts"] = new JObject(installed.Select(x => new JProperty(x, true)));
                File.WriteAllText(workspaceCopy,
                    "# pnpm runs install scripts only for the packages approved here; npm reads allowScripts in package.json\n" +
                    // older versions of pnpm don't accept the file without the packages, which is only the project itself
                    "packages:\n  - \".\"\n" +
                    "# Visual Studio looks for the server of TypeScript in the root node_modules, where pnpm doesn't put it otherwise\n" +
                    "publicHoistPattern:\n  - \"@typescript/typescript-*\"\n" +
                    "allowBuilds:\n" +
                    string.Concat(installed.Select(x => "  " + (x.StartsWith('@') ? "\"" + x + "\"" : x) + ": true\n")));
            }

            File.WriteAllText(PackageJsonCopy, root.ToString().Replace("\r", ""));
        }

        /// <summary>The pnpm-workspace.yaml of the template, see <see cref="WriteInstallScriptApprovals"/>.</summary>
        public static string PnpmWorkspaceCopy => Path.Combine(PackagePatchFolder, "pnpm-workspace.yaml");

        private static readonly char[] packageIdSplitChars = ['-', '.', '/'];
        private static string GetPossibleNuGetPackageId(string moduleName)
        {
            moduleName = moduleName.ToLowerInvariant();

            static string toNamespace(string src)
            {
                return string.Join(".", src.Split(packageIdSplitChars,
                    StringSplitOptions.RemoveEmptyEntries));
            }

            var idx = moduleName.IndexOf('/');
            if (idx < 0)
                return toNamespace(moduleName);

            var company = moduleName[1..idx];
            if (company == "serenity-is")
                company = "serenity";
            else if (company.Length > 0)
                company = toNamespace(company);

            return company + "." + toNamespace(moduleName[(idx + 1)..]);
        }

        private class PnpmWorkspaceYaml
        {
            public Dictionary<string, string> catalog { get; set; } = new(StringComparer.Ordinal);
            public Dictionary<string, Dictionary<string, string>> catalogs { get; set; } = new(StringComparer.Ordinal);
            public Dictionary<string, string> allowBuilds { get; set; }
        }
    }
}
#endif
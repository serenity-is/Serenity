using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Web.Script.Serialization;

namespace RootProjectWizard
{
    /// <summary>
    /// Finds and downloads the installer of the current LTS (long-term support) version of Node.js.
    /// </summary>
    public class NodeJsRelease
    {
        private const string DistUrl = "https://nodejs.org/dist/";

        public const string DownloadPageUrl = "https://nodejs.org/en/download";

        private NodeJsRelease(string version)
        {
            Version = version;
        }

        /// <summary>The version, e.g. v24.1.0</summary>
        public string Version { get; }

        /// <summary>
        /// Gets the current LTS version, or null if it can't be determined, e.g. without an internet connection.
        /// </summary>
        public static NodeJsRelease FindLatestLTS()
        {
            try
            {
                using (var reader = new StreamReader(Open(DistUrl + "index.json", timeoutSeconds: 15)))
                    return ParseLatestLTS(reader.ReadToEnd());
            }
            catch (Exception ex) when (ex is WebException || ex is IOException || ex is ArgumentException ||
                ex is InvalidOperationException)
            {
                return null;
            }
        }

        /// <summary>
        /// Gets the latest LTS version that has an installer from the list of all versions.
        /// </summary>
        public static NodeJsRelease ParseLatestLTS(string json)
        {
            // "lts" is the name of the release line, or false for the ones that are not LTS
            var version = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<List<Entry>>(json)
                .Where(x => x.lts is string && x.files != null && x.files.Contains("win-x64-msi"))
                .Select(x => x.version)
                .Where(x => System.Version.TryParse((x ?? "").TrimStart('v'), out _))
                .OrderByDescending(x => System.Version.Parse(x.TrimStart('v')))
                .FirstOrDefault();

            return version == null ? null : new NodeJsRelease(version);
        }

        /// <summary>
        /// Downloads the installer to a new file in the temporary folder, and returns its path.
        /// </summary>
        public string DownloadInstaller()
        {
            var name = "node-" + Version + "-x64.msi";
            var file = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N") + "-" + name);
            using (var source = Open(DistUrl + Version + "/" + name, timeoutSeconds: 60))
            using (var target = File.Create(file))
                source.CopyTo(target);

            return file;
        }

        private static Stream Open(string url, int timeoutSeconds)
        {
            var request = WebRequest.CreateHttp(url);
            request.Timeout = timeoutSeconds * 1000;
            return request.GetResponse().GetResponseStream();
        }

        private class Entry
        {
            public string version { get; set; }
            public object lts { get; set; }
            public List<string> files { get; set; }
        }
    }
}

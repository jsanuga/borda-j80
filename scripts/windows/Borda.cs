using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Borda · Simulador J/80")]
[assembly: AssemblyProduct("Borda")]
[assembly: AssemblyVersion("2.0.0.0")]

internal static class Borda
{
    [STAThread]
    private static void Main()
    {
        try
        {
            string html = ExtractHtml(Path.Combine(Path.GetTempPath(), "Borda-J80-v2"));
            Process.Start(new ProcessStartInfo(html) { UseShellExecute = true });
        }
        catch (Exception error)
        {
            MessageBox.Show("No se ha podido abrir Borda.\n\n" + error.Message, "Borda J/80",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            Environment.ExitCode = 1;
        }
    }

    internal static string ExtractHtml(string directory)
    {
        Directory.CreateDirectory(directory);
        string html = Path.Combine(directory, "Borda.html");
        string staging = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            using (Stream resource = typeof(Borda).Assembly.GetManifestResourceStream("Borda.html.gz"))
            using (var gzip = new GZipStream(resource, CompressionMode.Decompress))
            using (var output = new FileStream(staging, FileMode.CreateNew, FileAccess.Write))
                gzip.CopyTo(output);

            try { File.Move(staging, html); }
            catch (IOException)
            {
                if (!File.Exists(html)) throw;
                File.Replace(staging, html, null);
            }
            return html;
        }
        finally { File.Delete(staging); }
    }
}

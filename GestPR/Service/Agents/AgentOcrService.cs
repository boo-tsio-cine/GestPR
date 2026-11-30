using PDFtoImage;
using System.Globalization;
using System.Text.RegularExpressions;

namespace GestPR.Service.Agents
{
    // Agents/AgentOcrService.cs
    public class AgentOcrService : BackgroundService
    {
        // Tesseract n'est pas thread-safe : un seul traitement natif à la fois (partagé avec OcrService si besoin)
        public static readonly SemaphoreSlim TesseractLock = new(1, 1);

        private readonly AgentCommunicationChannel _bus;
        private readonly ILogger<AgentOcrService> _logger;

        public AgentOcrService(AgentCommunicationChannel bus, ILogger<AgentOcrService> logger)
        {
            _bus = bus;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await foreach (var message in _bus.CanalOcr.Reader.ReadAllAsync(stoppingToken))
            {
                try
                {
                    _logger.LogInformation("[Agent OCR] Traitement du document {Id}", message.Id);

                    byte[] imageBytes;
                    var extension = Path.GetExtension(message.CheminDocument).ToLowerInvariant();

                    if (extension == ".pdf")
                    {
                        // Le document est un PDF : on convertit sa première page en image
                        var pdfBytes = await File.ReadAllBytesAsync(message.CheminDocument, stoppingToken);
                        using var imageStream = new MemoryStream();
                        PDFtoImage.Conversion.SavePng(imageStream, pdfBytes, page: 0);
                        imageBytes = imageStream.ToArray();
                    }
                    else
                    {
                        // Le document est déjà une image (png, jpg...) : on le lit tel quel
                        imageBytes = await File.ReadAllBytesAsync(message.CheminDocument, stoppingToken);
                    }

                    var tessdataPath = Path.Combine(AppContext.BaseDirectory, "tessdata");
                    string texte;
                    await TesseractLock.WaitAsync(stoppingToken);
                    try
                    {
                        using var engine = new Tesseract.TesseractEngine(tessdataPath, "fra", Tesseract.EngineMode.LstmOnly);
                        using var img = Tesseract.Pix.LoadFromMemory(imageBytes);
                        using var page = engine.Process(img);
                        texte = page.GetText();
                    }
                    finally
                    {
                        TesseractLock.Release();
                    }

                    message.TexteExtrait = texte;
                    message.MontantDetecte = ExtraireMontant(message.TexteExtrait);
                    message.Statut = "Texte extrait";
                    message.Journal.Add($"OCR: montant détecté = {message.MontantDetecte}");

                    await _bus.CanalControle.Writer.WriteAsync(message, stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "[Agent OCR] Échec du traitement du document {Id}", message.Id);
                    message.Statut = "Erreur OCR : " + ex.Message;
                    message.Journal.Add($"OCR: erreur — {ex.Message}");
                    _bus.Historique.Add(message);
                }
            }
        }

        // Mots-clés de total, par ordre de priorité
        private static readonly string[] MotsClesMontant =
        {
            "net à payer", "net a payer", "total ttc", "montant ttc", "total général", "total general", "total", "montant"
        };

        private static readonly Regex Nombre = new(
            @"\d{1,3}(?:[ \u00A0\u202F.]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?", RegexOptions.Compiled);

        private static readonly Regex Devise = new(@"\b(Ar|MGA|Ariary)\b", RegexOptions.Compiled | RegexOptions.IgnoreCase);

        private decimal ExtraireMontant(string texte)
        {
            if (string.IsNullOrWhiteSpace(texte)) return 0;
            var lignes = texte.Split('\n');

            // 1) Lignes contenant un mot-clé de total : on prend le plus grand nombre de ces lignes
            foreach (var mot in MotsClesMontant)
            {
                decimal meilleur = 0;
                foreach (var ligne in lignes.Where(l => l.Contains(mot, StringComparison.OrdinalIgnoreCase)))
                    foreach (Match m in Nombre.Matches(ligne))
                        meilleur = Math.Max(meilleur, ConvertirNombre(m.Value));
                if (meilleur > 0) return meilleur;
            }

            // 2) Sinon : plus grand montant sur une ligne qui mentionne la devise (Ar, MGA, Ariary)
            decimal max = 0;
            foreach (var ligne in lignes.Where(l => Devise.IsMatch(l)))
                foreach (Match m in Nombre.Matches(ligne))
                    max = Math.Max(max, ConvertirNombre(m.Value));
            return max;
        }

        // "1 234 567,89" / "1.234.567" / "12,5" -> decimal
        private static decimal ConvertirNombre(string brut)
        {
            var s = brut.Replace(" ", "").Replace("\u00A0", "").Replace("\u202F", "");
            var sep = Math.Max(s.LastIndexOf('.'), s.LastIndexOf(','));
            if (sep >= 0 && s.Length - sep - 1 <= 2)
                s = s[..sep].Replace(".", "").Replace(",", "") + "." + s[(sep + 1)..];
            else
                s = s.Replace(".", "").Replace(",", "");
            return decimal.TryParse(s, NumberStyles.Number, CultureInfo.InvariantCulture, out var v) ? v : 0;
        }
    }

}
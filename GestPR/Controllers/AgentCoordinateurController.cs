using GestPR.Service.Agents;
using Microsoft.AspNetCore.Mvc;

namespace GestPR.Controllers
{
    [ApiController]
    [Route("api/agents/coordinateur")]
    public class AgentCoordinateurController : ControllerBase
    {
        private readonly AgentCoordinateurService _coordinateur;

        public AgentCoordinateurController(AgentCoordinateurService coordinateur) => _coordinateur = coordinateur;

        public record AffectationRequest(int DemandeId, int ValidateurId);
        public record PlafondRequest(decimal? Plafond);
        public record MontantRequest(decimal Montant);

        [HttpGet("dossiers")]
        public async Task<IActionResult> Dossiers() => Ok(await _coordinateur.GetDossiersEnAttenteAsync());

        [HttpGet("valideurs")]
        public async Task<IActionResult> Valideurs() => Ok(await _coordinateur.GetValideursAsync());

        [HttpPut("plafond/{validateurId:int}")]
        public async Task<IActionResult> DefinirPlafond(int validateurId, [FromBody] PlafondRequest req)
        {
            var (ok, message) = await _coordinateur.DefinirPlafondAsync(validateurId, req.Plafond);
            return ok ? Ok(new { message }) : BadRequest(new { message });
        }

        [HttpGet("recommandation/{demandeId:int}")]
        public async Task<IActionResult> Recommandation(int demandeId)
        {
            var r = await _coordinateur.RecommanderAsync(demandeId);
            return r == null ? NotFound(new { message = "Dossier introuvable." }) : Ok(r);
        }

        // Recommandation pour un dossier pas encore envoyé (aperçu avant envoi) : on fournit juste le montant
        [HttpPost("recommandation-montant")]
        public async Task<IActionResult> RecommandationMontant([FromBody] MontantRequest req)
        {
            if (req.Montant < 0) return BadRequest(new { message = "Montant invalide." });
            return Ok(await _coordinateur.RecommanderPourMontantAsync(req.Montant));
        }

        [HttpPost("affecter")]
        public async Task<IActionResult> Affecter([FromBody] AffectationRequest req)
        {
            var (ok, message) = await _coordinateur.AffecterAsync(req.DemandeId, req.ValidateurId);
            return ok ? Ok(new { message }) : BadRequest(new { message });
        }
    }
}
package br.com.flamengo.matchday.job;

import br.com.flamengo.matchday.socio.SocioExperienceService;
import br.com.flamengo.matchday.ticket.MatchdayTicketService;
import de.hybris.platform.cronjob.enums.CronJobResult;
import de.hybris.platform.cronjob.enums.CronJobStatus;
import de.hybris.platform.cronjob.model.CronJobModel;
import de.hybris.platform.servicelayer.cronjob.AbstractJobPerformable;
import de.hybris.platform.servicelayer.cronjob.PerformResult;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;


/**
 * Expiração (17/12): marca como Expirado os ingressos não utilizados até 3 h depois do início do
 * jogo e os vouchers de experiência não usados até o "Válido até" (CronJob flaExpiracaoCronJob, a
 * cada 10 minutos). Chave flamengo.expiracao.ativo.
 */
public class FlaExpiracaoJob extends AbstractJobPerformable<CronJobModel>
{
	private static final Logger LOG = LoggerFactory.getLogger(FlaExpiracaoJob.class);

	private MatchdayTicketService matchdayTicketService;
	private SocioExperienceService socioExperienceService;

	@Override
	public PerformResult perform(final CronJobModel cronJob)
	{
		boolean ok = true;
		int tickets = 0;
		int vouchers = 0;
		try
		{
			tickets = matchdayTicketService.expireOverdue();
		}
		catch (final RuntimeException e)
		{
			ok = false;
			LOG.error("Expiração de ingressos falhou", e);
		}
		try
		{
			vouchers = socioExperienceService.expireOverdue();
		}
		catch (final RuntimeException e)
		{
			ok = false;
			LOG.error("Expiração de vouchers falhou", e);
		}
		if (tickets > 0 || vouchers > 0)
		{
			LOG.info("Expiração: {} ingresso(s) e {} voucher(s)", Integer.valueOf(tickets), Integer.valueOf(vouchers));
		}
		return new PerformResult(ok ? CronJobResult.SUCCESS : CronJobResult.ERROR, CronJobStatus.FINISHED);
	}

	public void setMatchdayTicketService(final MatchdayTicketService matchdayTicketService)
	{
		this.matchdayTicketService = matchdayTicketService;
	}

	public void setSocioExperienceService(final SocioExperienceService socioExperienceService)
	{
		this.socioExperienceService = socioExperienceService;
	}
}

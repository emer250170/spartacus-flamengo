package br.com.flamengo.matchday.util;

import br.com.flamengo.matchday.enums.MatchdayTicketStatus;
import br.com.flamengo.matchday.model.MatchdayTicketModel;
import br.com.flamengo.matchday.model.SocioExperienceModel;
import br.com.flamengo.matchday.model.SocioRedemptionModel;
import de.hybris.platform.util.Config;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;


/**
 * Regra de expiração (17/12): produto com data de uso que não foi utilizado até a data
 * deixa de valer e fica "Expirado".
 * <ul>
 * <li>Ingresso: {@code flamengo.matchday.ingressos.expiracao.horas} (padrão 3) depois do início do
 * jogo, válido ou ainda aguardando pagamento;</li>
 * <li>Voucher de experiência: depois do último dia do "Válido até" da experiência (fim do dia, horário
 * de Brasília). Experiência sem "Válido até" não expira (como antes).</li>
 * </ul>
 * Chave {@code flamengo.expiracao.ativo} (padrão true): desligada, nada expira e nada é bloqueado
 * (os que já estão marcados como expirados continuam assim).
 */
public final class FlaExpiracao
{
	public static final String ENABLED_PROPERTY = "flamengo.expiracao.ativo";
	public static final String TICKET_HOURS_PROPERTY = "flamengo.matchday.ingressos.expiracao.horas";
	public static final int DEFAULT_TICKET_HOURS = 3;
	public static final TimeZone SAO_PAULO = TimeZone.getTimeZone("America/Sao_Paulo");
	private static final Locale PT = new Locale("pt");

	private FlaExpiracao()
	{
	}

	public static boolean isEnabled()
	{
		return Config.getBoolean(ENABLED_PROPERTY, true);
	}

	public static int ticketHours()
	{
		return Math.max(0, Config.getInt(TICKET_HOURS_PROPERTY, DEFAULT_TICKET_HOURS));
	}

	// ------------------------------------------------------------ ingresso

	/** Até quando o ingresso vale (início do jogo + horas); null = jogo sem data */
	public static Date ticketDeadline(final MatchdayTicketModel t)
	{
		final Date kickoff = t == null || t.getGame() == null ? null : t.getGame().getKickoff();
		return kickoff == null ? null : new Date(kickoff.getTime() + ticketHours() * 3600_000L);
	}

	/** Ingresso que ainda podia ser usado (válido ou aguardando pagamento) */
	public static boolean isOpen(final MatchdayTicketModel t)
	{
		return t != null && (t.getStatus() == null || t.getStatus() == MatchdayTicketStatus.VALIDO
				|| t.getStatus() == MatchdayTicketStatus.AGUARDANDO_PAGAMENTO);
	}

	/** Expirado: já marcado ou, com a regra ligada, aberto depois do prazo */
	public static boolean isExpired(final MatchdayTicketModel t, final Date now)
	{
		if (t == null)
		{
			return false;
		}
		if (t.getStatus() == MatchdayTicketStatus.EXPIRADO)
		{
			return true;
		}
		final Date deadline = ticketDeadline(t);
		return isEnabled() && isOpen(t) && deadline != null && !now.before(deadline);
	}

	// ------------------------------------------------------------ experiência e voucher

	/** Fim do último dia de uso (23:59:59.999 em Brasília); null = não expira */
	public static Date experienceDeadline(final SocioExperienceModel e)
	{
		final Date validUntil = e == null ? null : e.getValidUntil();
		if (validUntil == null)
		{
			return null;
		}
		// o dia é o do calendário de Brasília; data só de dia gravada em UTC (ImpEx, OData: 00:00 UTC)
		// é lida no próprio dia, e não no anterior
		final Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
		utc.setTime(validUntil);
		final boolean midnightUtc = utc.get(Calendar.HOUR_OF_DAY) == 0 && utc.get(Calendar.MINUTE) == 0
				&& utc.get(Calendar.SECOND) == 0 && utc.get(Calendar.MILLISECOND) == 0;
		final Calendar c = Calendar.getInstance(SAO_PAULO);
		c.setTime(validUntil);
		if (midnightUtc)
		{
			c.set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH));
		}
		c.set(Calendar.HOUR_OF_DAY, 23);
		c.set(Calendar.MINUTE, 59);
		c.set(Calendar.SECOND, 59);
		c.set(Calendar.MILLISECOND, 999);
		return c.getTime();
	}

	/** A data de uso da experiência já passou (com a regra ligada) */
	public static boolean isExpired(final SocioExperienceModel e, final Date now)
	{
		final Date deadline = experienceDeadline(e);
		return isEnabled() && deadline != null && now.after(deadline);
	}

	/** Voucher expirado: já marcado ou, com a regra ligada, sem uso nem cancelamento depois da data */
	public static boolean isExpired(final SocioRedemptionModel r, final Date now)
	{
		if (r == null)
		{
			return false;
		}
		if (r.getExpiredAt() != null)
		{
			return true;
		}
		return r.getCancelledAt() == null && r.getUsedAt() == null && isExpired(r.getExperience(), now);
	}

	// ------------------------------------------------------------ textos

	/** "O voucher X expirou em dd/MM/aaaa (válido até dd/MM/aaaa)" */
	public static String expiredMessage(final SocioRedemptionModel r)
	{
		final Date deadline = experienceDeadline(r.getExperience());
		return "O voucher " + r.getVoucher() + " expirou"
				+ (r.getExpiredAt() != null ? " em " + day(r.getExpiredAt()) : "")
				+ (deadline != null ? " (válido até " + day(deadline) + ")" : "");
	}

	public static String dateTime(final Date date)
	{
		return format(date, "dd/MM/yyyy HH:mm");
	}

	public static String day(final Date date)
	{
		return format(date, "dd/MM/yyyy");
	}

	protected static String format(final Date date, final String pattern)
	{
		if (date == null)
		{
			return "";
		}
		final SimpleDateFormat f = new SimpleDateFormat(pattern, PT);
		f.setTimeZone(SAO_PAULO);
		return f.format(date);
	}
}

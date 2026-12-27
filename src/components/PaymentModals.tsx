import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Settings,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  PLANS,
  type BillingCycle,
  type CurrencyDisplay,
  type PaymentMethod,
  type PaymentRequest,
  type PaymentSettings,
  type PlanConfig,
  type PlanId,
} from '../types';

export function getSafeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getSafeDonationAlertsUrl(raw: string): string | null {
  const safe = getSafeHttpsUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'www.donationalerts.com' && host !== 'donationalerts.com') {
      return null;
    }
    if (!parsed.pathname.startsWith('/r/') || parsed.pathname.length <= 3) {
      return null;
    }
    return `https://www.donationalerts.com${parsed.pathname}`;
  } catch {
    return null;
  }
}

function buildDonationAlertsCheckoutUrl(
  baseUrl: string,
  amountRub: number,
  commentText: string
): string | null {
  const safeBase = getSafeDonationAlertsUrl(baseUrl);
  if (!safeBase) return null;
  const parsed = new URL(safeBase);
  parsed.searchParams.set('amount', String(amountRub));
  parsed.searchParams.set('message', commentText);
  return parsed.toString();
}

export function generateOrderCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `DS-${code}`;
}

export function formatMoney(amount: number, currency: 'RUB' | 'KZT'): string {
  const formatted = new Intl.NumberFormat('ru-RU').format(amount);
  return currency === 'KZT' ? `${formatted} ₸` : `${formatted} ₽`;
}

function formatKaspiPhoneHint(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 16) {
    return 'Указывайте номер телефона Kaspi (+7 7XX ...), а не 16-значный номер банковской карты.';
  }
  if (digits.length < 10 || digits.length > 15) {
    return 'Введите корректный номер телефона (10–15 цифр), например +7 777 000 00 00.';
  }
  return null;
}

interface CheckoutModalProps {
  plan: PlanConfig;
  billingCycle: BillingCycle;
  orderCode: string;
  settings: PaymentSettings;
  freedomConfigured: boolean;
  freedomTestMode: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onSubmitRequest: (req: PaymentRequest) => void;
  onActivateTest: (planId: PlanId) => void;
}

export function CheckoutModal({
  plan,
  billingCycle,
  orderCode,
  settings,
  freedomConfigured,
  freedomTestMode,
  onClose,
  onOpenSettings,
  onSubmitRequest,
  onActivateTest,
}: CheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('visa');
  const [payerContact, setPayerContact] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [freedomLoading, setFreedomLoading] = useState(false);
  const [freedomError, setFreedomError] = useState<string | null>(null);
  const [freedomOrder, setFreedomOrder] = useState<{
    orderCode: string;
    redirectUrl: string;
    status: 'pending' | 'paid' | 'failed';
  } | null>(null);

  useEffect(() => {
    if (!freedomOrder || freedomOrder.status !== 'pending') return;
    const timer = window.setInterval(async () => {
      try {
        const resp = await fetch(
          `/api/payments/freedom/status/${encodeURIComponent(freedomOrder.orderCode)}`
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          status?: 'pending' | 'paid' | 'failed';
          planId?: PlanId;
        };
        if (data.status === 'paid') {
          setFreedomOrder((prev) => (prev ? { ...prev, status: 'paid' } : null));
          onActivateTest(data.planId ?? plan.id);
        } else if (data.status === 'failed') {
          setFreedomOrder((prev) => (prev ? { ...prev, status: 'failed' } : null));
        }
      } catch {
        // Ignore transient polling error
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [freedomOrder, onActivateTest, plan.id]);

  const handleInitFreedomPay = async () => {
    setFreedomError(null);
    setFreedomLoading(true);
    try {
      const resp = await fetch('/api/payments/freedom/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.id,
          billingCycle,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        orderCode?: string;
        redirectUrl?: string;
      };
      if (!resp.ok || !data.orderCode || !data.redirectUrl) {
        throw new Error(data.error || 'Не удалось создать счёт во Freedom Pay.');
      }
      const safeUrl = getSafeHttpsUrl(data.redirectUrl);
      if (!safeUrl) {
        throw new Error('Freedom Pay вернул некорректную ссылку оплаты.');
      }
      setFreedomOrder({
        orderCode: data.orderCode,
        redirectUrl: safeUrl,
        status: 'pending',
      });
    } catch (err) {
      setFreedomError(
        err instanceof Error ? err.message : 'Ошибка подключения к Freedom Pay.'
      );
    } finally {
      setFreedomLoading(false);
    }
  };

  const amountRub =
    billingCycle === 'annual' ? plan.priceAnnualPerMonth * 12 : plan.priceMonthly;
  const amountKzt =
    billingCycle === 'annual' ? plan.priceKztAnnualPerMonth * 12 : plan.priceKztMonthly;

  const safeVisaUrl = getSafeHttpsUrl(settings.visaCheckoutUrl);
  const safeKaspiUrl = getSafeHttpsUrl(settings.kaspiPayUrl);
  const hasKaspiPhone = settings.kaspiPhone.trim().length > 0;
  const commentText = `DemoScope ${orderCode}`;
  const safeDonationAlertsUrl = buildDonationAlertsCheckoutUrl(
    settings.donationAlertsUrl,
    amountRub,
    commentText
  );

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCreateRequest = () => {
    const req: PaymentRequest = {
      id: crypto.randomUUID(),
      orderCode,
      planId: plan.id,
      billingCycle,
      amountRub,
      amountKzt,
      method,
      payerContact: payerContact.trim().slice(0, 120),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    onSubmitRequest(req);
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-[#2C3442] bg-[#14171C] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#E5A024]">Оплата подписки</p>
            <h3 className="text-xl font-semibold text-[#ECEFF4]">{plan.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="p-1 text-[#7D8796] hover:text-[#ECEFF4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary */}
        <div className="p-4 rounded-lg bg-[#191D25] border border-[#262C36] space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm text-[#9AA4B2]">
              {billingCycle === 'annual' ? 'Годовая подписка (−20%)' : 'Месячная подписка'}
            </span>
            <span className="text-2xl font-mono tabular-nums font-semibold text-[#ECEFF4]">
              {formatMoney(amountKzt, 'KZT')}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#8B95A5]">
            <span>
              Код заказа:{' '}
              <span className="font-mono tabular-nums text-[#ECEFF4]">{orderCode}</span>
            </span>
            <span className="font-mono tabular-nums">≈ {formatMoney(amountRub, 'RUB')}</span>
          </div>
        </div>

        {submitted ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#30A46C]/10 border border-[#30A46C]/30 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#6BD3A1]">
                <Check className="w-4 h-4 shrink-0" />
                <span>Заявка {orderCode} сохранена</span>
              </div>
              <p className="text-xs text-[#C6CEDB] leading-relaxed">
                Заявка добавлена в локальный журнал на странице «Тарифы». Владелец сможет подтвердить её вручную после проверки поступления на Kaspi. Для автоматической активации без ручной проверки потребуется подключить серверный webhook платёжного провайдера.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 text-sm font-medium text-[#D4DAE3] bg-[#1C212A] hover:bg-[#252B36] border border-[#2C3442] rounded-lg transition-colors cursor-pointer"
              >
                Закрыть
              </button>
              <button
                type="button"
                onClick={() => {
                  onActivateTest(plan.id);
                  onClose();
                }}
                className="flex-1 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer"
              >
                Включить в тестовом режиме
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Method Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0F1216] border border-[#262C36]">
              <button
                type="button"
                onClick={() => setMethod('visa')}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  method === 'visa'
                    ? 'bg-[#252B36] text-[#ECEFF4]'
                    : 'text-[#8B95A5] hover:text-[#ECEFF4]'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>Карта Visa / MC</span>
              </button>
              <button
                type="button"
                onClick={() => setMethod('kaspi')}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  method === 'kaspi'
                    ? 'bg-[#252B36] text-[#ECEFF4]'
                    : 'text-[#8B95A5] hover:text-[#ECEFF4]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>Kaspi Gold KZ</span>
              </button>
            </div>

            {/* Method Content */}
            {method === 'visa' ? (
              <div className="space-y-3">
                {freedomConfigured ? (
                  <div className="p-4 rounded-lg bg-[#191D25] border border-[#262C36] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[#ECEFF4]">
                        Freedom Pay (Visa / Mastercard)
                      </p>
                      {freedomTestMode && (
                        <span className="text-[11px] font-medium text-[#E5A024]">
                          Песочница
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#C6CEDB] leading-relaxed">
                      Оплата проходит на защищённой странице Freedom Pay KZ с поддержкой любых карт Visa и Mastercard. После подтверждения платежа подписка активируется автоматически.
                    </p>

                    {freedomOrder?.status === 'paid' ? (
                      <div className="p-3 rounded-lg bg-[#30A46C]/15 border border-[#30A46C]/35 flex items-center gap-2 text-xs text-[#6BD3A1]">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Оплата подтверждена! Тариф «{plan.name}» активирован.</span>
                      </div>
                    ) : freedomOrder ? (
                      <div className="space-y-2.5">
                        <a
                          href={freedomOrder.redirectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors"
                        >
                          <span>Открыть оплату Freedom Pay</span>
                          <ExternalLink className="w-4 h-4 shrink-0" />
                        </a>
                        <p className="text-[11px] text-[#8B95A5] font-mono tabular-nums">
                          Заказ {freedomOrder.orderCode} ·{' '}
                          {freedomOrder.status === 'failed'
                            ? 'оплата не прошла, попробуйте снова'
                            : 'ожидаем подтверждение от Freedom Pay...'}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={freedomLoading}
                        onClick={() => void handleInitFreedomPay()}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {freedomLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Создаём счёт...</span>
                          </>
                        ) : (
                          <span>Оплатить через Freedom Pay</span>
                        )}
                      </button>
                    )}

                    {freedomError && (
                      <p className="text-xs text-[#F59A9E]">{freedomError}</p>
                    )}
                  </div>
                ) : safeDonationAlertsUrl ? (
                  <div className="p-4 rounded-lg bg-[#191D25] border border-[#262C36] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[#ECEFF4]">
                        Оплата через DonationAlerts
                      </p>
                      <span className="text-[11px] font-mono tabular-nums text-[#E5A024]">
                        {formatMoney(amountRub, 'RUB')}
                      </span>
                    </div>
                    <p className="text-xs text-[#C6CEDB] leading-relaxed">
                      Откроется защищённая страница DonationAlerts с уже заполненной суммой ({formatMoney(amountRub, 'RUB')}) и кодом заказа <span className="font-mono text-[#ECEFF4]">{orderCode}</span>. Покупатель может оплатить картой, а после оплаты нажать «Я оплатил — отправить заявку».
                    </p>
                    <a
                      href={safeDonationAlertsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors"
                    >
                      <span>Оплатить через DonationAlerts</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                    <p className="text-[11px] text-[#8B95A5]">
                      Не удаляйте код <span className="font-mono text-[#ECEFF4]">{orderCode}</span> из комментария — по нему владелец найдёт ваш платёж в ленте DonationAlerts.
                    </p>
                  </div>
                ) : safeVisaUrl ? (
                  <div className="p-4 rounded-lg bg-[#191D25] border border-[#262C36] space-y-3">
                    <p className="text-xs text-[#C6CEDB] leading-relaxed">
                      Оплата проходит на защищённой странице платёжного шлюза с поддержкой любых карт Visa и Mastercard. DemoScope не запрашивает и не хранит номер вашей карты или CVV.
                    </p>
                    <a
                      href={safeVisaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors"
                    >
                      <span>Перейти к оплате картой Visa</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-[#191D25] border border-[#262C36] space-y-3">
                    <p className="text-sm font-medium text-[#ECEFF4]">
                      Добавьте ссылку DonationAlerts или эквайринга
                    </p>
                    <div className="space-y-1 text-xs text-[#9AA4B2] leading-relaxed">
                      <p>1. В DonationAlerts откройте «Основные настройки» и скопируйте ссылку страницы доната вида https://www.donationalerts.com/r/ваш_ник.</p>
                      <p>2. Нажмите кнопку ниже и вставьте её в поле DonationAlerts — сумма и код заказа подставятся автоматически.</p>
                      <p>3. Позже при открытии ИП можно подключить автоматический Freedom Pay через Settings → Secrets.</p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5A024] hover:text-[#F0B23E] transition-colors cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Вставить ссылку DonationAlerts</span>
                    </button>
                  </div>
                )}

                <div className="flex items-start gap-2 text-xs text-[#8B95A5]">
                  <ShieldCheck className="w-4 h-4 text-[#30A46C] shrink-0 mt-0.5" />
                  <span>
                    Данные банковской карты вводятся только на стороне лицензированного платёжного шлюза.
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {safeKaspiUrl && (
                  <a
                    href={safeKaspiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors"
                  >
                    <span>Открыть оплату в Kaspi Pay</span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                )}

                {hasKaspiPhone ? (
                  <div className="rounded-lg bg-[#191D25] border border-[#262C36] divide-y divide-[#222831]">
                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#8B95A5]">
                          Телефон Kaspi Gold
                          {settings.recipientName ? ` · ${settings.recipientName}` : ''}
                        </p>
                        <p className="text-sm font-mono tabular-nums text-[#ECEFF4] truncate">
                          {settings.kaspiPhone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy('phone', settings.kaspiPhone)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#D4DAE3] bg-[#222833] hover:bg-[#2B3340] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'phone' ? (
                          <Check className="w-3.5 h-3.5 text-[#30A46C]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'phone' ? 'Скопировано' : 'Копировать'}</span>
                      </button>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#8B95A5]">Сумма перевода</p>
                        <p className="text-sm font-mono tabular-nums text-[#ECEFF4]">
                          {formatMoney(amountKzt, 'KZT')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy('amount', String(amountKzt))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#D4DAE3] bg-[#222833] hover:bg-[#2B3340] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'amount' ? (
                          <Check className="w-3.5 h-3.5 text-[#30A46C]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'amount' ? 'Скопировано' : 'Копировать'}</span>
                      </button>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#8B95A5]">Комментарий к переводу</p>
                        <p className="text-sm font-mono tabular-nums text-[#ECEFF4] truncate">
                          {commentText}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy('comment', commentText)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#D4DAE3] bg-[#222833] hover:bg-[#2B3340] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'comment' ? (
                          <Check className="w-3.5 h-3.5 text-[#30A46C]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'comment' ? 'Скопировано' : 'Копировать'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  !safeKaspiUrl && (
                    <div className="p-4 rounded-lg bg-[#191D25] border border-[#262C36] space-y-3">
                      <p className="text-sm font-medium text-[#ECEFF4]">
                        Реквизиты Kaspi ещё не заполнены
                      </p>
                      <p className="text-xs text-[#9AA4B2] leading-relaxed">
                        Укажите ваш номер телефона Kaspi Gold и (при наличии) ссылку Kaspi Pay, чтобы клиенты могли переводить оплату с комментарием кода заказа.
                      </p>
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5A024] hover:text-[#F0B23E] transition-colors cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span>Добавить реквизиты Kaspi</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Payer contact & submit confirmation */}
            <div className="space-y-2 pt-2 border-t border-[#222831]">
              <label htmlFor="payer-contact" className="block text-xs text-[#9AA4B2]">
                Ваш Telegram или email для подтверждения (необязательно)
              </label>
              <input
                id="payer-contact"
                type="text"
                value={payerContact}
                onChange={(e) => setPayerContact(e.target.value)}
                placeholder="@nickname или email@example.com"
                maxLength={120}
                className="w-full px-3 py-2 text-sm text-[#ECEFF4] bg-[#0F1216] border border-[#2C3442] rounded-lg placeholder:text-[#5B6472] focus:outline-none focus:border-[#E5A024]"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 text-sm font-medium text-[#D4DAE3] bg-[#1C212A] hover:bg-[#252B36] border border-[#2C3442] rounded-lg transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleCreateRequest}
                className="flex-1 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer"
              >
                Я оплатил — отправить заявку
              </button>
            </div>

            <div className="pt-2 border-t border-[#222831] flex items-center justify-between gap-3 text-xs">
              <span className="text-[#6E7785]">Нужно просто проверить функции?</span>
              <button
                type="button"
                onClick={() => {
                  onActivateTest(plan.id);
                  onClose();
                }}
                className="text-[#9AA4B2] hover:text-[#E5A024] transition-colors whitespace-nowrap cursor-pointer"
              >
                Активировать тестовый доступ
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface PaymentSettingsModalProps {
  settings: PaymentSettings;
  onSave: (next: PaymentSettings) => void;
  onClose: () => void;
}

export function PaymentSettingsModal({
  settings,
  onSave,
  onClose,
}: PaymentSettingsModalProps) {
  const [recipientName, setRecipientName] = useState(settings.recipientName);
  const [kaspiPhone, setKaspiPhone] = useState(settings.kaspiPhone);
  const [kaspiPayUrl, setKaspiPayUrl] = useState(settings.kaspiPayUrl);
  const [visaCheckoutUrl, setVisaCheckoutUrl] = useState(settings.visaCheckoutUrl);
  const [donationAlertsUrl, setDonationAlertsUrl] = useState(
    settings.donationAlertsUrl
  );
  const [currencyDisplay, setCurrencyDisplay] = useState<CurrencyDisplay>(
    settings.currencyDisplay
  );
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const phoneError = formatKaspiPhoneHint(kaspiPhone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }

    if (donationAlertsUrl.trim() && !getSafeDonationAlertsUrl(donationAlertsUrl)) {
      setFormError(
        'Ссылка DonationAlerts должна выглядеть как https://www.donationalerts.com/r/ваш_ник'
      );
      return;
    }

    if (kaspiPayUrl.trim() && !getSafeHttpsUrl(kaspiPayUrl)) {
      setFormError('Ссылка Kaspi Pay должна начинаться с https://');
      return;
    }

    if (visaCheckoutUrl.trim() && !getSafeHttpsUrl(visaCheckoutUrl)) {
      setFormError('Ссылка оплаты Visa / Mastercard должна начинаться с https://');
      return;
    }

    onSave({
      recipientName: recipientName.trim().slice(0, 80),
      kaspiPhone: kaspiPhone.trim().slice(0, 24),
      kaspiPayUrl: kaspiPayUrl.trim(),
      visaCheckoutUrl: visaCheckoutUrl.trim(),
      donationAlertsUrl: getSafeDonationAlertsUrl(donationAlertsUrl) || '',
      currencyDisplay,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-[#2C3442] bg-[#14171C] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#E5A024]">Настройка приёма оплат</p>
            <h3 className="text-xl font-semibold text-[#ECEFF4]">Kaspi Gold KZ и карты Visa</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="p-1 text-[#7D8796] hover:text-[#ECEFF4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 rounded-lg bg-[#191D25] border border-[#262C36] space-y-1.5 text-xs text-[#9AA4B2] leading-relaxed">
          <p className="font-medium text-[#ECEFF4]">Как подключить DonationAlerts</p>
          <p>
            1. В личном кабинете DonationAlerts скопируйте вашу ссылку отправки донатов вида{' '}
            <span className="font-mono text-[#ECEFF4]">
              https://www.donationalerts.com/r/ваш_ник
            </span>
            .
          </p>
          <p>
            2. Вставьте её в поле ниже — в окне оплаты сумма и код заказа{' '}
            <span className="font-mono text-[#ECEFF4]">DS-XXXX</span> будут подставляться
            автоматически.
          </p>
          <p>
            3. После перевода вы видите донат в ленте DonationAlerts по коду заказа и подтверждаете
            заявку. Учитывайте комиссии и лимиты вывода самой платформы.
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="da-url" className="block text-xs text-[#C6CEDB]">
              Ссылка DonationAlerts (https://www.donationalerts.com/r/...)
            </label>
            <input
              id="da-url"
              type="url"
              value={donationAlertsUrl}
              onChange={(e) => setDonationAlertsUrl(e.target.value)}
              placeholder="https://www.donationalerts.com/r/your_name"
              className="w-full px-3 py-2 text-sm text-[#ECEFF4] bg-[#0F1216] border border-[#2C3442] rounded-lg placeholder:text-[#5B6472] focus:outline-none focus:border-[#E5A024]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="visa-url" className="block text-xs text-[#C6CEDB]">
              Другая ссылка оплаты Visa / Mastercard (опционально)
            </label>
            <input
              id="visa-url"
              type="url"
              value={visaCheckoutUrl}
              onChange={(e) => setVisaCheckoutUrl(e.target.value)}
              placeholder="https://pay.freedompay.kz/..."
              className="w-full px-3 py-2 text-sm text-[#ECEFF4] bg-[#0F1216] border border-[#2C3442] rounded-lg placeholder:text-[#5B6472] focus:outline-none focus:border-[#E5A024]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="kaspi-url" className="block text-xs text-[#C6CEDB]">
              Ссылка Kaspi Pay для удалённой оплаты (https://)
            </label>
            <input
              id="kaspi-url"
              type="url"
              value={kaspiPayUrl}
              onChange={(e) => setKaspiPayUrl(e.target.value)}
              placeholder="https://pay.kaspi.kz/pay/..."
              className="w-full px-3 py-2 text-sm text-[#ECEFF4] bg-[#0F1216] border border-[#2C3442] rounded-lg placeholder:text-[#5B6472] focus:outline-none focus:border-[#E5A024]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="kaspi-phone" className="block text-xs text-[#C6CEDB]">
                Телефон Kaspi Gold
              </label>
              <input
                id="kaspi-phone"
                type="tel"
                value={kaspiPhone}
                onChange={(e) => setKaspiPhone(e.target.value)}
                placeholder="+7 777 000 00 00"
                maxLength={24}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#ECEFF4] bg-[#0F1216] border border-[#2C3442] rounded-lg placeholder:text-[#5B6472] focus:outline-none focus:border-[#E5A024]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="recipient-name" className="block text-xs text-[#C6CEDB]">
                Имя получателя (как в Kaspi)
              </label>
              <input
                id="recipient-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Например, Асет Н."
                maxLength={80}
                className="w-full px-3 py-2 text-sm text-[#ECEFF4] bg-[#0F1216] border border-[#2C3442] rounded-lg placeholder:text-[#5B6472] focus:outline-none focus:border-[#E5A024]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs text-[#C6CEDB]">Отображение валюты на карточках</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0F1216] border border-[#262C36]">
              {(
                [
                  { id: 'BOTH', label: '₸ и ₽' },
                  { id: 'KZT', label: 'Только ₸' },
                  { id: 'RUB', label: 'Только ₽' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCurrencyDisplay(opt.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    currencyDisplay === opt.id
                      ? 'bg-[#252B36] text-[#ECEFF4]'
                      : 'text-[#8B95A5] hover:text-[#ECEFF4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-[#E5484D]/10 border border-[#E5484D]/30 text-xs text-[#F59A9E]">
            {formError}
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 text-sm font-medium text-[#D4DAE3] bg-[#1C212A] hover:bg-[#252B36] border border-[#2C3442] rounded-lg transition-colors cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="submit"
            className="flex-1 py-2.5 px-4 text-sm font-semibold text-[#0D0F12] bg-[#E5A024] hover:bg-[#F0B23E] rounded-lg transition-colors cursor-pointer"
          >
            Сохранить
          </button>
        </div>
      </form>
    </div>
  );
}

export function getPlanLabel(planId: PlanId): string {
  return PLANS[planId].name;
}

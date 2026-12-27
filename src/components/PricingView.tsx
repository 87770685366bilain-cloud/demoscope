import { useEffect, useState } from 'react';
import { Check, CreditCard, Minus, Settings, Smartphone } from 'lucide-react';
import {
  PLANS,
  type BillingCycle,
  type PaymentRequest,
  type PaymentSettings,
  type PlanConfig,
  type PlanId,
} from '../types';
import {
  CheckoutModal,
  PaymentSettingsModal,
  formatMoney,
  generateOrderCode,
  getPlanLabel,
  getSafeDonationAlertsUrl,
  getSafeHttpsUrl,
} from './PaymentModals';

interface PricingViewProps {
  currentPlan: PlanId;
  billingCycle: BillingCycle;
  freeUsedCount: number;
  upgradeReason?: string | null;
  onChangeBillingCycle: (cycle: BillingCycle) => void;
  onActivatePlan: (planId: PlanId) => void;
}

const PAYMENT_SETTINGS_KEY = 'demoscope_payment_settings_v1';
const PAYMENT_REQUESTS_KEY = 'demoscope_payment_requests_v1';

const DEFAULT_DONATION_ALERTS_URL = 'https://www.donationalerts.com/r/demoscope';

const DEFAULT_SETTINGS: PaymentSettings = {
  recipientName: '',
  kaspiPhone: '',
  kaspiPayUrl: '',
  visaCheckoutUrl: '',
  donationAlertsUrl: DEFAULT_DONATION_ALERTS_URL,
  currencyDisplay: 'BOTH',
};

function loadPaymentSettings(): PaymentSettings {
  try {
    const raw = window.localStorage.getItem(PAYMENT_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PaymentSettings>;
    const savedDa =
      typeof parsed.donationAlertsUrl === 'string'
        ? getSafeDonationAlertsUrl(parsed.donationAlertsUrl)
        : null;
    return {
      recipientName: typeof parsed.recipientName === 'string' ? parsed.recipientName : '',
      kaspiPhone: typeof parsed.kaspiPhone === 'string' ? parsed.kaspiPhone : '',
      kaspiPayUrl:
        typeof parsed.kaspiPayUrl === 'string' && getSafeHttpsUrl(parsed.kaspiPayUrl)
          ? parsed.kaspiPayUrl
          : '',
      visaCheckoutUrl:
        typeof parsed.visaCheckoutUrl === 'string' && getSafeHttpsUrl(parsed.visaCheckoutUrl)
          ? parsed.visaCheckoutUrl
          : '',
      donationAlertsUrl: savedDa || DEFAULT_DONATION_ALERTS_URL,
      currencyDisplay:
        parsed.currencyDisplay === 'KZT' ||
        parsed.currencyDisplay === 'RUB' ||
        parsed.currencyDisplay === 'BOTH'
          ? parsed.currencyDisplay
          : 'BOTH',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadPaymentRequests(): PaymentRequest[] {
  try {
    const raw = window.localStorage.getItem(PAYMENT_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PaymentRequest =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.orderCode === 'string' &&
        (item.planId === 'free' || item.planId === 'premium' || item.planId === 'pro') &&
        (item.method === 'visa' || item.method === 'kaspi') &&
        (item.status === 'pending' ||
          item.status === 'approved' ||
          item.status === 'rejected') &&
        typeof item.amountKzt === 'number' &&
        typeof item.amountRub === 'number'
    );
  } catch {
    return [];
  }
}

export function PricingView({
  currentPlan,
  billingCycle,
  freeUsedCount,
  upgradeReason,
  onChangeBillingCycle,
  onActivatePlan,
}: PricingViewProps) {
  const [pendingPlan, setPendingPlan] = useState<PlanConfig | null>(null);
  const [orderCode, setOrderCode] = useState<string>('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(() =>
    loadPaymentSettings()
  );
  const [requests, setRequests] = useState<PaymentRequest[]>(() => loadPaymentRequests());
  const [freedomConfig, setFreedomConfig] = useState<{
    freedomConfigured: boolean;
    freedomTestMode: boolean;
  }>({ freedomConfigured: false, freedomTestMode: true });

  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.freedomConfigured === 'boolean') {
          setFreedomConfig({
            freedomConfigured: data.freedomConfigured,
            freedomTestMode: Boolean(data.freedomTestMode),
          });
        }
      })
      .catch(() => {
        // Ignore config check error
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PAYMENT_SETTINGS_KEY, JSON.stringify(paymentSettings));
    } catch {
      // Ignore storage error
    }
  }, [paymentSettings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PAYMENT_REQUESTS_KEY,
        JSON.stringify(requests.slice(0, 30))
      );
    } catch {
      // Ignore storage error
    }
  }, [requests]);

  const planList: PlanConfig[] = [PLANS.free, PLANS.premium, PLANS.pro];

  const getRubPrice = (plan: PlanConfig) =>
    billingCycle === 'annual' ? plan.priceAnnualPerMonth : plan.priceMonthly;

  const getKztPrice = (plan: PlanConfig) =>
    billingCycle === 'annual' ? plan.priceKztAnnualPerMonth : plan.priceKztMonthly;

  const openCheckout = (plan: PlanConfig) => {
    setOrderCode(generateOrderCode());
    setPendingPlan(plan);
  };

  const handleAddRequest = (req: PaymentRequest) => {
    setRequests((prev) => [req, ...prev]);
  };

  const handleRequestAction = (id: string, status: 'approved' | 'rejected') => {
    setRequests((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
    if (status === 'approved') {
      const target = requests.find((item) => item.id === id);
      if (target) {
        onActivatePlan(target.planId);
      }
    }
  };

  const comparisonRows: Array<{
    feature: string;
    free: string | boolean;
    premium: string | boolean;
    pro: string | boolean;
  }> = [
    { feature: 'Количество разборов', free: '1 разбор', premium: 'Безлимит', pro: 'Безлимит' },
    { feature: 'Размер видеофайла', free: 'До 500 МБ', premium: 'До 5 ГБ', pro: 'До 5 ГБ' },
    { feature: 'Кадров на один разбор', free: 'До 4', premium: 'До 14', pro: 'До 20' },
    { feature: 'Глубина анализа', free: 'Базовая', premium: 'Расширенная', pro: 'Глубокая (Pro)' },
    { feature: 'Видимые ошибки в отчёте', free: 'Первые 3', premium: 'Все ошибки', pro: 'Все ошибки' },
    { feature: '2D тактическая схема', free: true, premium: true, pro: true },
    { feature: '3D арена с векторами угроз', free: false, premium: true, pro: true },
    { feature: 'Чат с тренером по разбору', free: false, premium: true, pro: true },
    { feature: 'Экспорт отчёта (HTML и JSON)', free: false, premium: true, pro: true },
    { feature: 'Конструктор прицела и autoexec.cfg', free: false, premium: true, pro: true },
    { feature: 'Калькулятор экономики CS2', free: false, premium: false, pro: true },
    { feature: 'Таймер разминки перед матчем', free: false, premium: false, pro: true },
    { feature: 'Сравнение двух разборов в истории', free: false, premium: false, pro: true },
    { feature: 'Скачивание DemoScope (ZIP)', free: false, premium: false, pro: true },
  ];

  const renderCell = (val: string | boolean) => {
    if (typeof val === 'boolean') {
      return val ? (
        <Check className="w-4 h-4 text-[#30A46C] mx-auto" aria-label="Доступно" />
      ) : (
        <Minus className="w-4 h-4 text-[#4B5360] mx-auto" aria-label="Недоступно" />
      );
    }
    return <span className="font-mono tabular-nums text-xs text-[#DCE1E9]">{val}</span>;
  };

  const hasVisaLink = Boolean(getSafeHttpsUrl(paymentSettings.visaCheckoutUrl));
  const hasDonationAlerts = Boolean(
    getSafeDonationAlertsUrl(paymentSettings.donationAlertsUrl)
  );
  const hasKaspiConfigured =
    Boolean(getSafeHttpsUrl(paymentSettings.kaspiPayUrl)) ||
    paymentSettings.kaspiPhone.trim().length > 0;

  return (
    <div className="space-y-12">
      {/* Header + Billing Cycle Toggle */}
      <section className="space-y-6 text-center max-w-2xl mx-auto">
        <p className="text-xs font-medium tracking-wide text-[#E5A024]">Тарифы и подписки</p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#ECEFF4] [text-wrap:balance]">
          Выберите уровень разбора и инструментов
        </h1>
        <p className="text-sm sm:text-base text-[#9AA4B2] leading-relaxed">
          Первый разбор доступен бесплатно. Оплата тарифов поддерживает переход на защищённую ссылку карт Visa / Mastercard и перевод Kaspi Gold KZ.
        </p>

        {upgradeReason && (
          <div className="px-4 py-3 rounded-lg bg-[#E5A024]/10 border border-[#E5A024]/30 text-sm text-[#F8D891]">
            {upgradeReason}
          </div>
        )}

        <div className="inline-flex items-center gap-1 p-1 bg-[#14171C] border border-[#262C36] rounded-lg">
          <button
            type="button"
            onClick={() => onChangeBillingCycle('monthly')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              billingCycle === 'monthly'
                ? 'bg-[#252B36] text-[#ECEFF4]'
                : 'text-[#8B95A5] hover:text-[#ECEFF4]'
            }`}
          >
            Помесячно
          </button>
          <button
            type="button"
            onClick={() => onChangeBillingCycle('annual')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              billingCycle === 'annual'
                ? 'bg-[#E5A024] text-[#0D0F12] font-semibold'
                : 'text-[#8B95A5] hover:text-[#ECEFF4]'
            }`}
          >
            На год (−20%)
          </button>
        </div>
      </section>

      {/* 3 Plan Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {planList.map((plan) => {
          const isCurrent = currentPlan === plan.id;
          const isFeatured = plan.id === 'premium';
          const rubPrice = getRubPrice(plan);
          const kztPrice = getKztPrice(plan);
          const showKztPrimary = paymentSettings.currencyDisplay !== 'RUB';

          return (
            <div
              key={plan.id}
              className={`flex flex-col rounded-xl border p-6 gap-6 ${
                isFeatured
                  ? 'bg-[#171B22] border-[#E5A024]/70'
                  : 'bg-[#14171C] border-[#262C36]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={
                      plan.id === 'pro' ? 'text-[#E5A024] font-medium' : 'text-[#8B95A5]'
                    }
                  >
                    {plan.audience}
                  </span>
                  {isCurrent && (
                    <span className="font-medium text-[#30A46C] shrink-0">Активен</span>
                  )}
                </div>
                <h2 className="text-2xl font-semibold text-[#ECEFF4]">{plan.name}</h2>
                <div className="pt-2 flex items-baseline gap-1.5">
                  <span className="text-4xl font-semibold font-mono tabular-nums text-[#ECEFF4]">
                    {showKztPrimary
                      ? formatMoney(kztPrice, 'KZT')
                      : formatMoney(rubPrice, 'RUB')}
                  </span>
                  <span className="text-sm text-[#7D8796]">
                    {plan.priceMonthly === 0 ? '/ навсегда' : '/ месяц'}
                  </span>
                </div>
                {plan.priceMonthly > 0 && paymentSettings.currencyDisplay === 'BOTH' && (
                  <p className="text-xs text-[#8B95A5] font-mono tabular-nums">
                    ≈ {formatMoney(rubPrice, 'RUB')} / мес
                    {billingCycle === 'annual'
                      ? ` · ${formatMoney(kztPrice * 12, 'KZT')} / год`
                      : ''}
                  </p>
                )}
                {plan.priceMonthly > 0 &&
                  paymentSettings.currencyDisplay !== 'BOTH' &&
                  billingCycle === 'annual' && (
                    <p className="text-xs text-[#8B95A5] font-mono tabular-nums">
                      Оплата за год:{' '}
                      {showKztPrimary
                        ? formatMoney(kztPrice * 12, 'KZT')
                        : formatMoney(rubPrice * 12, 'RUB')}
                    </p>
                  )}
                {plan.id === 'free' && (
                  <p className="text-xs text-[#8B95A5] font-mono tabular-nums">
                    Использовано разборов: {freeUsedCount} / 1
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={isCurrent}
                onClick={() => {
                  if (plan.id === 'free') {
                    onActivatePlan('free');
                  } else {
                    openCheckout(plan);
                  }
                }}
                className={`w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                  isCurrent
                    ? 'bg-[#202630] text-[#7D8796] border border-[#2C3442]'
                    : isFeatured || plan.id === 'pro'
                    ? 'bg-[#E5A024] hover:bg-[#F0B23E] text-[#0D0F12]'
                    : 'bg-[#1E232C] hover:bg-[#272E3A] text-[#ECEFF4] border border-[#2D3543]'
                }`}
              >
                {isCurrent
                  ? 'Текущий тариф'
                  : plan.id === 'free'
                  ? 'Переключиться на Базовый'
                  : `Подключить ${plan.name}`}
              </button>

              <ul className="space-y-3 pt-4 border-t border-[#222831] flex-1">
                {plan.highlights.map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-sm text-[#D4DAE3]">
                    <Check className="w-4 h-4 text-[#E5A024] shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {/* Owner Payout Setup Strip (Visa -> Kaspi Gold KZ) */}
      <section className="rounded-xl border border-[#262C36] bg-[#14171C] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#ECEFF4]">
              Приём оплаты: Visa / Mastercard и Kaspi Gold KZ
            </h2>
            <p className="text-sm text-[#9AA4B2]">
              Укажите ссылку казахстанского эквайринга (Freedom Pay, TipTop Pay, CloudPayments KZ) и реквизиты Kaspi для получения оплат без сбора данных карты на сайте.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#ECEFF4] bg-[#1F2530] hover:bg-[#28303E] border border-[#2F3847] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Настроить реквизиты</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#222831]">
          <div className="flex items-start gap-3">
            <CreditCard className="w-4 h-4 text-[#E5A024] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-medium text-[#ECEFF4]">Любые карты Visa / Mastercard</p>
              <p className="text-xs text-[#8B95A5]">
                {freedomConfig.freedomConfigured
                  ? `Freedom Pay API подключён (${
                      freedomConfig.freedomTestMode ? 'песочница' : 'боевой режим'
                    }) — счета создаются автоматически.`
                  : hasDonationAlerts
                  ? 'DonationAlerts подключён — сумма и код заказа подставляются в ссылку автоматически.'
                  : hasVisaLink
                  ? 'Платёжная ссылка подключена — клиенты оплачивают на защищённой странице провайдера.'
                  : 'Не подключено — вставьте ссылку DonationAlerts в «Настроить реквизиты».'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Smartphone className="w-4 h-4 text-[#E5A024] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-medium text-[#ECEFF4]">Kaspi Gold / Kaspi Pay</p>
              <p className="text-xs text-[#8B95A5]">
                {hasKaspiConfigured
                  ? `Настроено${
                      paymentSettings.kaspiPhone ? ` · ${paymentSettings.kaspiPhone}` : ''
                    }${paymentSettings.recipientName ? ` · ${paymentSettings.recipientName}` : ''}.`
                  : 'Не настроено — добавьте телефон Kaspi Gold или ссылку удалённой оплаты Kaspi Pay.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Local Payment Requests Journal */}
      {requests.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-[#ECEFF4]">
              Заявки на оплату (локальный журнал)
            </h2>
            <span className="text-xs text-[#7D8796] font-mono tabular-nums">
              {requests.length} записей
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#262C36] bg-[#14171C]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#262C36] text-xs text-[#8B95A5]">
                  <th className="py-3 px-4 font-medium">Код</th>
                  <th className="py-3 px-4 font-medium">Тариф</th>
                  <th className="py-3 px-4 font-medium">Способ</th>
                  <th className="py-3 px-4 font-medium">Сумма</th>
                  <th className="py-3 px-4 font-medium">Контакт</th>
                  <th className="py-3 px-4 font-medium">Статус</th>
                  <th className="py-3 px-4 font-medium text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222831]">
                {requests.map((req) => (
                  <tr key={req.id} className="hover:bg-[#191D24] transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#ECEFF4] whitespace-nowrap">
                      {req.orderCode}
                    </td>
                    <td className="py-3 px-4 text-[#D4DAE3] whitespace-nowrap">
                      {getPlanLabel(req.planId)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#9AA4B2] whitespace-nowrap">
                      {req.method === 'visa' ? 'Visa / MC' : 'Kaspi Gold'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#ECEFF4] whitespace-nowrap">
                      {formatMoney(req.amountKzt, 'KZT')}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#9AA4B2]">
                      {req.payerContact || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {req.status === 'pending' && (
                        <span className="text-[#E5A024]">Ожидает проверки</span>
                      )}
                      {req.status === 'approved' && (
                        <span className="text-[#30A46C]">Подтверждена</span>
                      )}
                      {req.status === 'rejected' && (
                        <span className="text-[#E5484D]">Отклонена</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {req.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRequestAction(req.id, 'approved')}
                            className="px-2.5 py-1 text-xs font-medium text-[#0D0F12] bg-[#30A46C] hover:bg-[#3BB97C] rounded-md transition-colors cursor-pointer"
                          >
                            Подтвердить
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestAction(req.id, 'rejected')}
                            className="px-2.5 py-1 text-xs text-[#C6CEDB] bg-[#232934] hover:bg-[#2E3645] rounded-md transition-colors cursor-pointer"
                          >
                            Отклонить
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#5B6472]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#6E7785]">
            Журнал хранится только в этом браузере. Для приёма заявок от реальных пользователей со всех устройств потребуется подключить серверную базу и webhook платёжного провайдера.
          </p>
        </section>
      )}

      {/* Feature Matrix */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-[#ECEFF4]">Подробное сравнение тарифов</h2>
        <div className="overflow-x-auto rounded-xl border border-[#262C36] bg-[#14171C]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#262C36] text-xs text-[#8B95A5]">
                <th className="py-3.5 px-4 font-medium">Возможность</th>
                <th className="py-3.5 px-4 font-medium text-center whitespace-nowrap">Базовый</th>
                <th className="py-3.5 px-4 font-medium text-center whitespace-nowrap text-[#E5A024]">
                  Премиум
                </th>
                <th className="py-3.5 px-4 font-medium text-center whitespace-nowrap text-[#ECEFF4]">
                  Премиум Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222831]">
              {comparisonRows.map((row) => (
                <tr key={row.feature} className="hover:bg-[#191D24] transition-colors">
                  <td className="py-3 px-4 text-[#D4DAE3]">{row.feature}</td>
                  <td className="py-3 px-4 text-center">{renderCell(row.free)}</td>
                  <td className="py-3 px-4 text-center">{renderCell(row.premium)}</td>
                  <td className="py-3 px-4 text-center">{renderCell(row.pro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[#6E7785]">
          DemoScope не запрашивает и не хранит номера банковских карт и CVV. Суммы в тенге указаны ориентировочно.
        </p>
      </section>

      {pendingPlan && (
        <CheckoutModal
          plan={pendingPlan}
          billingCycle={billingCycle}
          orderCode={orderCode}
          settings={paymentSettings}
          freedomConfigured={freedomConfig.freedomConfigured}
          freedomTestMode={freedomConfig.freedomTestMode}
          onClose={() => setPendingPlan(null)}
          onOpenSettings={() => {
            setPendingPlan(null);
            setSettingsOpen(true);
          }}
          onSubmitRequest={handleAddRequest}
          onActivateTest={(planId) => onActivatePlan(planId)}
        />
      )}

      {settingsOpen && (
        <PaymentSettingsModal
          settings={paymentSettings}
          onSave={setPaymentSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

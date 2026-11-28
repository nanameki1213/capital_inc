// 画面の文言（docs/design/presenters.md 3章）。表示する文字列はここにまとめる（coding-rules 2章）。
// 立地・業態・設備・段階・メニューの名前は、マスターデータの name を使う。

export const TEXTS = {
  playerCompanyFallback: "わたしの会社",
  weekLabel: (week: number) => `第${String(week + 1)}週`,
  storePlTitle: "店舗損益計算書",
  vacantLot: "空き物件",
  plSections: {
    sales: "売上高",
    costOfSales: "売上原価",
    grossProfit: "売上総利益",
    sga: "販売費及び一般管理費",
    operatingProfit: "営業利益",
    extraordinary: "特別損失",
    netProfit: "純利益",
  },
  plRows: {
    sales: "売上",
    ingredients: "食材費",
    staffWages: "人件費（店員）",
    managerSalary: "人件費（店長）",
    rent: "家賃",
    depreciation: "減価償却費",
    lease: "リース料",
    upfrontFee: "前金",
    other: "その他（維持費）",
    leasePenalty: "違約金",
    lossOnSale: "売却損",
    writeOff: "帳簿の残り",
  },
  kpis: {
    customers: "客数",
    averageSpend: "お客さん1人あたりの売上",
    lostCustomers: "入れなかった客",
  },
  satisfaction: { food: "料理", service: "接客", value: "値ごろ感", comfort: "居心地" },
  abilities: { operations: "運営", coaching: "接客の指導", leadership: "人をまとめる力" },
  benchmark: (rate: string) => `目安 ${rate}以下`,
  status: {
    constructing: (weeks: string) => `工事中（${weeks}で開店）`,
    open: "営業中",
    renovating: (weeks: string) => `改装中（${weeks}で再開）`,
    closed: "閉店",
  },
  badges: {
    constructing: (weeks: string) => `工事中 ${weeks}`,
    expiring: "まもなく消えます",
    full: "満席",
  },
  bottleneck: {
    seats: "いまは席が詰まっています",
    equipment: "いまは設備が詰まっています",
    staff: "いまは人手が詰まっています",
  },
  investments: { interior: "内装", exterior: "外装", seats: "席" },
  equipmentEffect: (capacity: number) => `1週間に${String(capacity)}まで出せる`,
  interiorEffect: (comfort: number) => `居心地 ${String(comfort)}`,
  exteriorEffect: (attraction: number) => `目を引く力 ${String(attraction)}`,
  shortfall: (amount: string) => `あと ${amount} 足りません`,
  warning: {
    grace: (weeks: string) => `現金がマイナスです。${weeks}で倒産します`,
    bankrupt: "倒産しました",
  },
  notices: {
    constructionStarted: (company: string, location: string, weeks: string) =>
      `${company}が${location}に新しい店を出します（${weeks}で開店）`,
    opened: (store: string) => `${store}が開店しました`,
    closed: (store: string) => `${store}が閉店しました`,
    priceDown: (store: string, to: string) => `${store}が値下げしました（価格 ${to}）`,
    managerAppointed: (manager: string, store: string) =>
      `${manager}さんが${store}の店長になりました`,
    leaseRenewed: (store: string, amount: string) =>
      `${store}の設備のリースを借りなおしました（週 ${amount}）`,
    cashWentNegative: (weeks: string) =>
      `現金がマイナスになりました。${weeks}のうちに立て直さないと倒産します`,
    solvencyRecovered: "現金がプラスに戻りました",
    companyBankrupt: (company: string) => `${company}が倒産しました`,
  },
  gameOver: {
    title: "倒産しました",
    summary: (weeks: number, stores: number) =>
      `${String(weeks)}週のあいだ経営し、${String(stores)}店を出しました`,
  },
} as const;

import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LETTER_CATEGORIES, type LetterRecord } from '../types/letter';
import { extractMonthKeyFromDate, getMonthInfoFromKey } from '../utils/months';

interface LetterChartsProps {
  letters: LetterRecord[];
  isLoading: boolean;
  activeCategory: string;
  activeMonthFilter: string;
  onSelectCategory: (category: string) => void;
  onSelectMonth: (monthKey: string) => void;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

interface CategoryChartPoint {
  kategori: string;
  jumlah: number;
}

interface MonthlyChartPoint {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  jumlah: number;
}

interface TooltipPayloadItem {
  value?: number;
  payload?: CategoryChartPoint | MonthlyChartPoint;
}

const ChartTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const point = item.payload;
  const title =
    point && 'fullLabel' in point
      ? point.fullLabel
      : point && 'kategori' in point
        ? point.kategori
        : '';

  return (
    <div className="bg-white border border-slate-200 rounded-md px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900">{title}</p>
      <p className="text-slate-600 mt-0.5 font-mono tabular-nums">
        {item.value ?? 0} surat
      </p>
    </div>
  );
};

export const LetterCharts: React.FC<LetterChartsProps> = ({
  letters,
  isLoading,
  activeCategory,
  activeMonthFilter,
  onSelectCategory,
  onSelectMonth,
}) => {
  const categoryData = useMemo<CategoryChartPoint[]>(() => {
    const counts = new Map<string, number>();
    for (const cat of LETTER_CATEGORIES) {
      counts.set(cat, 0);
    }
    for (const letter of letters) {
      counts.set(letter.kategori, (counts.get(letter.kategori) ?? 0) + 1);
    }
    return LETTER_CATEGORIES.map((kategori) => ({
      kategori,
      jumlah: counts.get(kategori) ?? 0,
    }));
  }, [letters]);

  const monthlyData = useMemo<MonthlyChartPoint[]>(() => {
    const counts = new Map<string, number>();
    for (const letter of letters) {
      const key = extractMonthKeyFromDate(letter.tanggalSurat);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, jumlah]) => {
        const [year, mm] = monthKey.split('-');
        const monthIdx = Math.max(0, Math.min(11, Number(mm) - 1));
        const info = getMonthInfoFromKey(monthKey);
        return {
          monthKey,
          shortLabel: `${SHORT_MONTHS[monthIdx]} ${year}`,
          fullLabel: info.monthLabel,
          jumlah,
        };
      });
  }, [letters]);

  if (isLoading) {
    return (
      <section
        aria-label="Ringkasan Visualisasi Surat"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="bg-white border border-slate-200 rounded-lg p-5 h-[290px] flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="h-4 w-44 bg-slate-100 rounded animate-pulse" />
              <div className="h-3 w-64 bg-slate-100 rounded animate-pulse" />
            </div>
            <div className="h-[196px] w-full bg-slate-50 rounded animate-pulse" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Ringkasan Visualisasi Surat"
      className="grid grid-cols-1 lg:grid-cols-2 gap-6"
    >
      {/* Bar Chart: Jumlah Surat per Kategori */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Jumlah Surat per Kategori
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik batang grafik untuk menyaring daftar berdasarkan kategori
            </p>
          </div>
          {activeCategory !== 'Semua' && (
            <button
              type="button"
              onClick={() => onSelectCategory('Semua')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset ({activeCategory})
            </button>
          )}
        </div>

        {letters.length === 0 ? (
          <div className="h-[216px] flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
            Belum ada data surat untuk grafik kategori.
          </div>
        ) : (
          <div className="h-[216px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="kategori"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F8FAFC' }}
                  content={<ChartTooltip />}
                />
                <Bar
                  dataKey="jumlah"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                  className="cursor-pointer"
                  onClick={(_barData, index) => {
                    const target = categoryData[index];
                    if (target) {
                      onSelectCategory(
                        activeCategory === target.kategori ? 'Semua' : target.kategori
                      );
                    }
                  }}
                >
                  {categoryData.map((entry) => {
                    const isSelected = activeCategory === entry.kategori;
                    const isDimmed =
                      activeCategory !== 'Semua' && !isSelected;
                    return (
                      <Cell
                        key={entry.kategori}
                        fill={
                          isSelected
                            ? '#1E40AF'
                            : isDimmed
                              ? '#CBD5E1'
                              : '#1D4ED8'
                        }
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Area Chart: Tren Surat per Bulan */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Tren Surat per Bulan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribusi volume surat masuk/tercatat secara kronologis
            </p>
          </div>
          {activeMonthFilter !== 'Semua' && (
            <button
              type="button"
              onClick={() => onSelectMonth('Semua')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Semua Bulan
            </button>
          )}
        </div>

        {monthlyData.length === 0 ? (
          <div className="h-[216px] flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
            Belum ada data surat untuk tren bulanan.
          </div>
        ) : (
          <div className="h-[216px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={monthlyData}
                margin={{ top: 8, right: 12, left: -18, bottom: 4 }}
                onClick={(state) => {
                  const activeIdx =
                    typeof state?.activeTooltipIndex === 'number'
                      ? state.activeTooltipIndex
                      : -1;
                  const target = monthlyData[activeIdx];
                  if (target) {
                    onSelectMonth(
                      activeMonthFilter === target.monthKey
                        ? 'Semua'
                        : target.monthKey
                    );
                  }
                }}
              >
                <defs>
                  <linearGradient
                    id="letterTrendGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="jumlah"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#letterTrendGradient)"
                  dot={{
                    r: 4,
                    fill: '#1D4ED8',
                    stroke: '#FFFFFF',
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 6,
                    fill: '#1E40AF',
                    stroke: '#FFFFFF',
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
};

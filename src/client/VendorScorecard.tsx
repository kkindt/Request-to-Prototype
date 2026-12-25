import { useEffect, useState } from 'react';
import { canViewScorecard } from '../shared/permissions.ts';
import { shortDate } from '../shared/dates.ts';
import { percent, rate } from '../shared/scorecard.ts';
import type { RateCell, Role, ScorecardResponse, VendorScore } from '../shared/types.ts';
import { ApiError, downloadCsv, getJson } from './api.ts';
import { Loading } from './Loading.tsx';
import { useLoad } from './hooks.ts';
import { Alert } from './ui/components/Alert/Alert';
import { Button } from './ui/components/Button/Button';
import { DataTable, type Column } from './ui/components/DataTable/DataTable';
import { EmptyState } from './ui/components/EmptyState/EmptyState';
import { useToast } from './ui/components/Toast/Toast';

const WEEKS = 8;

function Rate({ cell }: { cell: RateCell }) {
  return (
    <span className="rate">
      <span className="rate__pct">{percent(cell)}</span>
      <span className="rate__n">
        {cell.hits} of {cell.total}
      </span>
    </span>
  );
}

const sortRate = (cell: RateCell) => rate(cell) ?? -1;

const columns: Column<VendorScore>[] = [
  { id: 'vendor', header: 'Vendor', rowHeader: true, sortValue: (v) => v.vendor.name, cell: (v) => (
    <>
      {v.vendor.name}
      <span className="cell-sub">{v.vendor.category}</span>
    </>
  ) },
  { id: 'deliveries', header: 'Deliveries', align: 'end', sortValue: (v) => v.deliveries, cell: (v) => v.deliveries },
  { id: 'onTime', header: 'On time', align: 'end', sortValue: (v) => sortRate(v.onTime), cell: (v) => <Rate cell={v.onTime} /> },
  { id: 'inFull', header: 'In full', align: 'end', sortValue: (v) => sortRate(v.inFull), cell: (v) => <Rate cell={v.inFull} /> },
  { id: 'quality', header: 'No damage', align: 'end', sortValue: (v) => sortRate(v.quality), cell: (v) => <Rate cell={v.quality} /> },
  { id: 'reason', header: 'Top late reason', sortValue: (v) => v.topLateReason ?? '', cell: (v) => v.topLateReason ?? 'None late' },
];

export function VendorScorecard({ role }: { role: Role }) {
  const allowed = canViewScorecard(role).allowed;
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);
  const card = useLoad(
    () => (allowed ? getJson<ScorecardResponse>(`/scorecard?weeks=${WEEKS}`, role) : Promise.reject(new Error('hidden'))),
    `${role}`,
  );

  useEffect(() => {
    document.title = 'Vendor scorecard · Delivery tracker';
  }, []);

  if (!allowed) {
    return (
      <>
        <div className="page-head">
          <h1 tabIndex={-1}>Vendor scorecard</h1>
        </div>
        <EmptyState kind="no-permission" title="The vendor scorecard is for buyers and managers." headingLevel={2}>
          <p>Receiving leads work from the board. Switch role at the top of the page to see the scorecard.</p>
        </EmptyState>
      </>
    );
  }

  async function download() {
    setDownloading(true);
    try {
      await downloadCsv(`/scorecard.csv?weeks=${WEEKS}`, role, `vendor-scorecard-${card.data?.to ?? 'latest'}.csv`);
      toast.show('Scorecard downloaded');
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'The download failed. Try again.', { tone: 'error' });
    } finally {
      setDownloading(false);
    }
  }

  const data = card.data;
  return (
    <>
      <div className="page-head page-head--row">
        <div>
          <h1 tabIndex={-1}>Vendor scorecard</h1>
          <p className="muted">
            {data ? `Last ${data.weeks} weeks, ${shortDate(data.from)} to ${shortDate(data.to)}.` : `Last ${WEEKS} weeks.`} Each rate counts
            every delivery once, so a busy week weighs more than a quiet one.
          </p>
        </div>
        <Button onClick={download} loading={downloading} disabledReason={data ? undefined : 'Available once the scorecard loads.'}>
          Download CSV
        </Button>
      </div>

      {card.state === 'error' && (
        <Alert tone="error" title="The scorecard didn't load." action={<Button onClick={() => void card.reload()}>Try again</Button>}>
          {card.error}
        </Alert>
      )}
      {!data && card.state === 'loading' && (
        <Loading>Loading scorecard…</Loading>
      )}

      {data && (
        <>
          <ul className="tiles" aria-label="All vendors">
            <Tile label="On time" cell={data.overall.onTime} note="Arrived by the first promised date." />
            <Tile label="In full" cell={data.overall.inFull} note="Arrived with nothing short." />
            <Tile label="No damage" cell={data.overall.quality} note="Arrived with nothing damaged." />
          </ul>

          <section className="panel" aria-labelledby="vendors-h">
            <h2 id="vendors-h">By vendor</h2>
            <DataTable
              caption={`Vendor rates, ${shortDate(data.from)} to ${shortDate(data.to)}`}
              captionHidden
              columns={columns.map((c) =>
                c.id === 'vendor'
                  ? { ...c, footer: 'All vendors' }
                  : c.id === 'deliveries'
                    ? { ...c, footer: data.overall.deliveries }
                    : c.id === 'onTime'
                      ? { ...c, footer: <Rate cell={data.overall.onTime} /> }
                      : c.id === 'inFull'
                        ? { ...c, footer: <Rate cell={data.overall.inFull} /> }
                        : c.id === 'quality'
                          ? { ...c, footer: <Rate cell={data.overall.quality} /> }
                          : { ...c, footer: data.overall.lateReasons[0]?.reason ?? '' },
              )}
              rows={data.vendors}
              getRowId={(v) => v.vendor.id}
              defaultSort={{ columnId: 'onTime', direction: 'ascending' }}
              emptyContent={<EmptyState title="No deliveries in this window." />}
            />
          </section>

          <div className="detail-grid">
            <section className="panel" aria-labelledby="weeks-h">
              <h2 id="weeks-h">On time by week</h2>
              <DataTable
                caption="On-time rate by week, all vendors"
                captionHidden
                columns={[
                  { id: 'week', header: 'Week of', rowHeader: true, cell: (w) => shortDate(w.weekStart) },
                  { id: 'rate', header: 'On time', align: 'end', cell: (w) => <Rate cell={w.onTime} /> },
                ]}
                rows={data.byWeek}
                getRowId={(w) => w.weekStart}
              />
            </section>
            <section className="panel" aria-labelledby="reasons-h">
              <h2 id="reasons-h">Why deliveries were late</h2>
              {data.overall.lateReasons.length === 0 ? (
                <p>No late deliveries in this window.</p>
              ) : (
                <DataTable
                  caption="Late reasons, all vendors"
                  captionHidden
                  columns={[
                    { id: 'reason', header: 'Reason', rowHeader: true, cell: (r) => r.reason },
                    { id: 'count', header: 'Late deliveries', align: 'end', cell: (r) => r.count },
                  ]}
                  rows={data.overall.lateReasons}
                  getRowId={(r) => r.reason}
                />
              )}
              <p className="muted small">"No reason logged" means the delivery came late and neither the buyer nor the dock recorded why.</p>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Tile({ label, cell, note }: { label: string; cell: RateCell; note: string }) {
  return (
    <li className="tile panel">
      <p className="tile__label">{label}</p>
      <p className="tile__value">{percent(cell)}</p>
      <p className="tile__note">
        {cell.hits} of {cell.total}. {note}
      </p>
    </li>
  );
}

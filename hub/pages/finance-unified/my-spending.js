'use strict';

(() => {
  const el = id => document.getElementById(id);
  const fields = {
    start: el('spending-start'), end: el('spending-end'), next: el('spending-next'),
    prev: el('spending-prev'), status: el('spending-status'), retry: el('spending-retry')
  };
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const dateScopeStart = '2025-01-01';
  const pageSize = 20;
  const count = new Intl.NumberFormat('zh-CN');
  const money = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let records = [], daily = [], currencies = [], unknownDates = 0, page = 0;

  function node(tag, value, className) {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    if (className) element.className = className;
    return element;
  }

  function project(rows) {
    const projected = [], seen = new Set();
    let withoutDate = 0;
    for (const row of rows) {
      if (row.included !== 1 || row.consumptionExcluded === true || !['expense', 'refund'].includes(row.nature)) continue;
      // The canonical transaction key counts a payment once, even where it has multiple evidence sources.
      if (typeof row.id !== 'string' || !row.id || seen.has(row.id)) {
        throw new Error('公开账本的交易主键缺失或重复');
      }
      seen.add(row.id);
      if (!datePattern.test(row.date || '')) {
        withoutDate += 1;
        continue;
      }
      if (row.date < dateScopeStart) continue;
      const refundPosted = row.bank !== '商户收据'
        && (String(row.dateBasis || '').includes('交易日') || datePattern.test(row.postingDate || ''));
      projected.push({
        date: row.date,
        currency: /^[A-Z]{3}$/.test(row.currency || '') ? row.currency : null,
        cents: Number.isSafeInteger(row.cents) && row.cents >= 0 ? row.cents : null,
        category: row.category || '类别待确认',
        kind: row.nature === 'refund' && !refundPosted ? 'pending' : row.nature
      });
    }
    return { projected, withoutDate };
  }

  function aggregate(rows, keys) {
    const groups = new Map();
    for (const row of rows) {
      const dimensions = keys.map(key => row[key]);
      const key = JSON.stringify(dimensions);
      if (!groups.has(key)) {
        groups.set(key, {
          ...Object.fromEntries(keys.map((name, index) => [name, dimensions[index]])),
          expense: 0, refund: 0, expenses: 0, refunds: 0
        });
      }
      const group = groups.get(key);
      group[row.kind] += row.cents;
      if (row.kind === 'expense') group.expenses += 1;
      if (row.kind === 'refund') group.refunds += 1;
    }
    return [...groups.values()];
  }

  function showTotals(totals) {
    const cards = currencies.map(currency => {
      const total = totals.find(item => item.currency === currency);
      const card = node('article', undefined, 'spending-card');
      const list = node('dl');
      card.append(node('h2', currency), list);
      const metrics = [
        ['消费', total && money.format(total.expense / 100), total?.expenses],
        ['已确认到账退款', total && money.format(total.refund / 100), total?.refunds],
        ['净额', total && money.format((total.expense - total.refund) / 100)]
      ];
      for (const [label, value, entries] of metrics) {
        const line = node('div', undefined, label === '净额' ? 'spending-net' : '');
        const amount = node('dd', value ?? '—');
        if (entries !== undefined) amount.append(node('small', ' · ' + count.format(entries) + ' 笔'));
        line.append(node('dt', label), amount);
        list.append(line);
      }
      if (!total) card.append(node('small', '该期间没有已确认记录'));
      return card;
    });
    el('spending-totals').replaceChildren(...cards);
  }

  function showTable(host, rows, hasDate) {
    if (!rows.length) {
      host.replaceChildren(node('p', '该期间没有符合条件的已确认记录。'));
      return;
    }
    const names = [...(hasDate ? ['日期'] : []), '类别', '原币', '消费', '到账退款', '净额'];
    const table = node('table', undefined, 'spending-table');
    table.setAttribute('aria-labelledby', hasDate ? 'date-heading' : 'category-heading');
    const head = table.createTHead().insertRow();
    names.forEach((label, index) => {
      const cell = node('th', label, index >= names.length - 3 ? 'money' : '');
      cell.scope = 'col';
      head.append(cell);
    });
    const body = table.createTBody();
    for (const item of rows) {
      const line = body.insertRow();
      const values = [
        ...(hasDate ? [item.date] : []), item.category, item.currency,
        money.format(item.expense / 100), money.format(item.refund / 100),
        money.format((item.expense - item.refund) / 100)
      ];
      values.forEach((value, index) => {
        const cell = node('td', value, index >= names.length - 3 ? 'money' : '');
        cell.dataset.label = names[index];
        line.append(cell);
      });
    }
    host.replaceChildren(table);
  }

  function showDates() {
    const start = page * pageSize;
    const items = daily.slice(start, start + pageSize);
    showTable(el('spending-dates'), items, true);
    fields.prev.disabled = page === 0;
    fields.next.disabled = start + items.length >= daily.length;
    el('spending-page').textContent = daily.length
      ? `第 ${start + 1}–${start + items.length} 组，共 ${count.format(daily.length)} 组` : '无记录';
  }

  function render() {
    const { start, end, status } = fields;
    const results = el('spending-results');
    results.hidden = false;
    if (start.value && end.value && start.value > end.value) {
      status.textContent = '开始日期须早于或等于结束日期。';
      results.hidden = true;
      return;
    }
    const inPeriod = records.filter(row => (!start.value || row.date >= start.value) && (!end.value || row.date <= end.value));
    const pending = inPeriod.filter(row => row.kind === 'pending').length;
    const unknown = inPeriod.filter(row => row.kind !== 'pending' && (row.cents === null || row.currency === null)).length;
    const confirmed = inPeriod.filter(row => row.kind !== 'pending' && row.cents !== null && row.currency !== null);
    const notes = [
      '已核实到账的全额或部分退款，其关联消费及已到账退款成对移出统计。跨年分别按扣款和退款的入账日期处理。原流水可在统一账库的银行记录中查看。',
      confirmed.length ? `${count.format(confirmed.length)} 笔已确认消费与到账退款。` : '该期间没有已确认记录，实际消费情况未知。',
      pending ? `${count.format(pending)} 笔退款到账待确认，未计入净额。` : '',
      unknown ? `${count.format(unknown)} 笔金额或币种待确认，未计入净额。` : '',
      unknownDates ? `${count.format(unknownDates)} 笔日期待确认，未计入期间统计。` : ''
    ];
    status.textContent = notes.filter(Boolean).join(' ');
    showTotals(aggregate(confirmed, ['currency']));
    const byCategory = aggregate(confirmed, ['currency', 'category']);
    byCategory.sort((a, b) => a.currency.localeCompare(b.currency) || b.expense - a.expense || a.category.localeCompare(b.category, 'zh-CN'));
    showTable(el('spending-categories'), byCategory, false);
    daily = aggregate(confirmed, ['date', 'category', 'currency']);
    daily.sort((a, b) => b.date.localeCompare(a.date) || a.currency.localeCompare(b.currency) || a.category.localeCompare(b.category, 'zh-CN'));
    page = 0;
    showDates();
  }

  function reset() {
    fields.start.value = dateScopeStart;
    fields.end.value = '';
    render();
  }

  async function load() {
    fields.retry.hidden = true;
    fields.status.textContent = '正在读取已发布的财务快照…';
    try {
      // The owner refreshes this existing transaction projection together with finance-unified.
      const response = await fetch('../../data/finance.json', { cache: 'no-cache', credentials: 'omit' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      const transactions = payload.queries?.transactions;
      if (!Array.isArray(transactions?.rows)) throw new Error('公开账本格式不正确');
      const projection = project(transactions.rows);
      records = projection.projected;
      unknownDates = projection.withoutDate;
      currencies = [...new Set(records.map(row => row.currency).filter(Boolean))].sort();
      const latest = transactions.source?.asOfDate;
      el('coverage').textContent = `统计自 ${dateScopeStart} 起。` +
        (datePattern.test(latest || '') ? `账本最近观察日 ${latest}。` : '账本最近观察日待确认。') +
        ' 部分账户或账期尚无完整记录。';
      el('period').disabled = false;
      reset();
    } catch (error) {
      fields.status.textContent = `读取公开快照失败（${error.message}），请重试。`;
      fields.retry.hidden = false;
    }
  }

  fields.start.addEventListener('change', render);
  fields.end.addEventListener('change', render);
  el('spending-reset').addEventListener('click', reset);
  fields.prev.addEventListener('click', () => { page -= 1; showDates(); });
  fields.next.addEventListener('click', () => { page += 1; showDates(); });
  fields.retry.addEventListener('click', load);
  load();
})();

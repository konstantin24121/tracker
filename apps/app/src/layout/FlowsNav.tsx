import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { flowEditPath, flowViewPath } from '../flows/paths';
import { useFlows, useUpdateFlow } from '../flows/useFlows';
import { Icon, IconButton, Input, Menu, MenuItem } from '../ui';
import styles from './FlowsNav.module.css';

function readClickDelayMs(): number {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue('--duration-normal')
    .trim();
  if (raw.endsWith('ms')) return Number.parseFloat(raw);
  if (raw.endsWith('s')) return Number.parseFloat(raw) * 1000;
  return 0;
}

export function FlowsNav() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const flows = useFlows();
  const update = useUpdateFlow();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const clickTimer = useRef<number | null>(null);
  const skipSave = useRef(false);
  const items = flows.data?.items ?? [];

  useEffect(() => {
    return () => {
      if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
    };
  }, []);

  const openFlow = (id: string) => {
    if (clickTimer.current !== null) window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      navigate(flowViewPath(id));
      clickTimer.current = null;
    }, readClickDelayMs());
  };

  const startEdit = (id: string, title: string) => {
    if (clickTimer.current !== null) {
      window.clearTimeout(clickTimer.current);
      clickTimer.current = null;
    }
    setEditingId(id);
    setDraft(title);
  };

  const saveEdit = () => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!editingId) return;
    const next = draft.trim();
    const current = items.find((item) => item.id === editingId);
    setEditingId(null);
    if (!next || !current || next === current.title) return;
    update.mutate({ id: editingId, title: next });
  };

  if (items.length === 0) return null;

  return (
    <div className={styles.list}>
      {items.map((flow) => {
        const viewPath = flowViewPath(flow.id);
        const editPath = flowEditPath(flow.id);
        const active = location.pathname === viewPath || location.pathname === editPath;
        if (editingId === flow.id) {
          return (
            <div key={flow.id} className={`${styles.row} ${active ? styles.active : ''}`}>
              <Input
                className={styles.edit}
                value={draft}
                autoFocus
                aria-label={t('flow.titleLabel')}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={saveEdit}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                  if (event.key === 'Escape') {
                    skipSave.current = true;
                    setEditingId(null);
                  }
                }}
              />
            </div>
          );
        }
        return (
          <div key={flow.id} className={`${styles.row} ${active ? styles.active : ''}`}>
            <button
              type="button"
              className={styles.item}
              onClick={() => openFlow(flow.id)}
              onDoubleClick={() => startEdit(flow.id, flow.title)}
            >
              {flow.title}
            </button>
            <div className={styles.more}>
              <Menu
                inline
                align="end"
                trigger={
                  <IconButton label={t('flow.more')} size="xs">
                    <Icon name="more" size="sm" />
                  </IconButton>
                }
              >
                <MenuItem icon={<Icon name="edit" size="sm" />} onClick={() => navigate(editPath)}>
                  {t('flow.edit')}
                </MenuItem>
              </Menu>
            </div>
          </div>
        );
      })}
    </div>
  );
}

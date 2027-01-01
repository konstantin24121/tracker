import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dictationTarget } from '../agents/transcription';
import { thinkingPhrases } from '../locale/thinkingPhrases.js';
import { useAgentsCatalog } from '../agents/useAgents';
import { WorkItemCard, workItemCardDefaultConfig, type UserComponentConfig } from '../ux';
import {
  Accordion,
  AgentIcon,
  Alert,
  AppContent,
  Avatar,
  AvatarGroup,
  Badge,
  Banner,
  Breadcrumb,
  Button,
  ButtonGroup,
  Card,
  ChatDraftCard,
  ChatThink,
  Checkbox,
  Chip,
  Code,
  CodeBlock,
  Combobox,
  Composer,
  DatePicker,
  DateTimePicker,
  Divider,
  Drawer,
  DueDate,
  EmptyState,
  Field,
  FileField,
  Grid,
  Heading,
  Icon,
  IconButton,
  Input,
  Kbd,
  LabelChip,
  List,
  ListItem,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Message,
  MessageThread,
  Modal,
  MultiSelect,
  NumberInput,
  Page,
  Pagination,
  Priority,
  Progress,
  Radio,
  RadioGroup,
  SearchField,
  SegmentedControl,
  Select,
  Skeleton,
  Slider,
  Spinner,
  SplitPane,
  Stack,
  Stat,
  StatusDot,
  StatusMark,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabStrip,
  Text,
  Textarea,
  TextLink,
  TimePicker,
  Timeline,
  TimelineItem,
  Toast,
  ToastViewport,
  Toggle,
  Toolbar,
  ToolbarGroup,
  Tooltip,
  TopBar,
  Truncate,
  type PriorityLevel,
  type ToastTone,
} from '../ui';
import styles from './DevPage.module.css';

const SECTIONS = [
  'tokens',
  'typography',
  'buttons',
  'badges',
  'forms',
  'choice',
  'dates',
  'feedback',
  'data',
  'navigation',
  'overlays',
  'tracker',
  'chat',
  'ux',
] as const;

type SectionId = (typeof SECTIONS)[number];

const PEOPLE = [
  { value: 'ada', label: 'Ada Lovelace' },
  { value: 'alan', label: 'Alan Turing' },
  { value: 'grace', label: 'Grace Hopper' },
  { value: 'edsger', label: 'Edsger Dijkstra' },
];

function Playground({
  title,
  controls,
  children,
}: {
  title: string;
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.panel}>
      <Heading as="h3" size="sm">
        {title}
      </Heading>
      {controls ? <div className={styles.controls}>{controls}</div> : null}
      <div className={styles.preview}>{children}</div>
    </div>
  );
}

function Control({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={styles.control}>
      <Text size="sm" tone="muted">
        {label}
      </Text>
      {children}
    </label>
  );
}

export function DevPage() {
  const { t } = useTranslation();
  const catalog = useAgentsCatalog();
  const [section, setSection] = useState<SectionId>('tokens');

  const [buttonVariant, setButtonVariant] = useState<
    'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'contrast'
  >('primary');
  const [buttonSize, setButtonSize] = useState<'sm' | 'md' | 'lg' | 'xl'>('md');
  const [buttonDisabled, setButtonDisabled] = useState(false);
  const [buttonLoading, setButtonLoading] = useState(false);
  const [buttonPill, setButtonPill] = useState(false);

  const [badgeTone, setBadgeTone] = useState<
    'neutral' | 'accent' | 'success' | 'warning' | 'danger'
  >('accent');
  const [chipSelected, setChipSelected] = useState(true);

  const [inputValue, setInputValue] = useState('Review merge request');
  const [inputInvalid, setInputInvalid] = useState(false);
  const [inputDisabled, setInputDisabled] = useState(false);
  const [checked, setChecked] = useState(true);
  const [indeterminate, setIndeterminate] = useState(false);
  const [radio, setRadio] = useState('board');
  const [toggle, setToggle] = useState(true);
  const [slider, setSlider] = useState(40);
  const [selectValue, setSelectValue] = useState('review');

  const [combo, setCombo] = useState<string | null>('ada');
  const [multi, setMulti] = useState<string[]>(['ada', 'grace']);
  const [date, setDate] = useState<string | null>('2026-12-31');
  const [time, setTime] = useState('09:30');
  const [dateTime, setDateTime] = useState('2026-12-31T09:30');

  const [alertTone, setAlertTone] = useState<'info' | 'success' | 'warning' | 'danger'>('info');
  const [progress, setProgress] = useState(64);
  const [tab, setTab] = useState('all');
  const [segment, setSegment] = useState('board');
  const [page, setPage] = useState(2);
  const [step, setStep] = useState('review');

  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastTone | null>(null);

  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [overdue, setOverdue] = useState(false);

  const [showPriority, setShowPriority] = useState(true);
  const [showDue, setShowDue] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showProgress, setShowProgress] = useState(true);

  const cardConfig = useMemo<UserComponentConfig>(() => {
    const meta = workItemCardDefaultConfig.slots.find((slot) => slot.name === 'meta')?.items ?? [];
    const footer =
      workItemCardDefaultConfig.slots.find((slot) => slot.name === 'footer')?.items ?? [];
    return {
      ...workItemCardDefaultConfig,
      slots: workItemCardDefaultConfig.slots.map((slot) => {
        if (slot.name === 'meta') {
          return {
            ...slot,
            items: meta.filter((item) => {
              if (item.kind === 'priority') return showPriority;
              if (item.kind === 'dueDate') return showDue;
              if (item.kind === 'label') return showLabels;
              return true;
            }),
          };
        }
        if (slot.name === 'footer') {
          return {
            ...slot,
            items: footer.filter((item) => (item.kind === 'progress' ? showProgress : true)),
          };
        }
        return slot;
      }),
    };
  }, [showDue, showLabels, showPriority, showProgress]);

  const sectionLabel = {
    tokens: t('dev.section.tokens'),
    typography: t('dev.section.typography'),
    buttons: t('dev.section.buttons'),
    badges: t('dev.section.badges'),
    forms: t('dev.section.forms'),
    choice: t('dev.section.choice'),
    dates: t('dev.section.dates'),
    feedback: t('dev.section.feedback'),
    data: t('dev.section.data'),
    navigation: t('dev.section.navigation'),
    overlays: t('dev.section.overlays'),
    tracker: t('dev.section.tracker'),
    chat: t('dev.section.chat'),
    ux: t('dev.section.ux'),
  } as const;

  return (
    <>
      <TopBar title={t('dev.title')} />
      <AppContent>
        <Page dev align="start">
          <Text tone="muted">{t('dev.intro')}</Text>
          <div className={styles.layout}>
            <nav className={styles.catalog} aria-label={t('dev.catalog')}>
              {SECTIONS.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`${styles.catalogButton} ${section === id ? styles.catalogActive : ''}`}
                  onClick={() => setSection(id)}
                >
                  {sectionLabel[id]}
                </button>
              ))}
            </nav>
            <div>
              {section === 'tokens' ? (
                <section className={styles.section}>
                  <Playground title={t('dev.section.tokens')}>
                    <div className={styles.swatchRow}>
                      {(
                        [
                          ['bg', 'var(--color-bg)'],
                          ['surface', 'var(--color-surface)'],
                          ['accent', 'var(--color-accent)'],
                          ['success', 'var(--color-success)'],
                          ['warning', 'var(--color-warning)'],
                          ['danger', 'var(--color-danger)'],
                          ['text', 'var(--color-text)'],
                          ['muted', 'var(--color-text-muted)'],
                        ] as const
                      ).map(([name, color]) => (
                        <div key={name} className={styles.swatch}>
                          <div className={styles.swatchColor} style={{ background: color }} />
                          <Text size="xs" tone="muted">
                            {name}
                          </Text>
                        </div>
                      ))}
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'typography' ? (
                <section className={styles.section}>
                  <Playground title="Heading / Text">
                    <div className={styles.stackPreview}>
                      <Heading as="h1" size="display" family="serif">
                        Display
                      </Heading>
                      <Heading as="h1" size="lg">
                        Heading lg
                      </Heading>
                      <Heading as="h2">Heading md</Heading>
                      <Heading as="h3" size="sm">
                        Heading sm
                      </Heading>
                      <Text size="lg">Text lg</Text>
                      <Text>Text md</Text>
                      <Text size="sm" tone="muted">
                        Text sm muted
                      </Text>
                      <Text size="xs" tone="faint">
                        Text xs faint
                      </Text>
                      <Text tone="danger">Danger</Text>
                      <Text tone="success">Success</Text>
                      <TextLink href="#typography">Text link</TextLink>
                      <Code>flow.view</Code>
                      <CodeBlock>{`{ "component": "WorkItemCard", "slots": [] }`}</CodeBlock>
                      <Truncate>
                        A very long task title that should truncate in a compact tracker row
                      </Truncate>
                      <Kbd>⌘K</Kbd>
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'buttons' ? (
                <section className={styles.section}>
                  <Playground
                    title="Button"
                    controls={
                      <>
                        <Control label={t('dev.control.variant')}>
                          <Select
                            value={buttonVariant}
                            onChange={(event) =>
                              setButtonVariant(event.target.value as typeof buttonVariant)
                            }
                          >
                            <option value="primary">primary</option>
                            <option value="secondary">secondary</option>
                            <option value="soft">soft</option>
                            <option value="ghost">ghost</option>
                            <option value="danger">danger</option>
                            <option value="contrast">contrast</option>
                          </Select>
                        </Control>
                        <Control label={t('dev.control.size')}>
                          <Select
                            value={buttonSize}
                            onChange={(event) =>
                              setButtonSize(event.target.value as typeof buttonSize)
                            }
                          >
                            <option value="sm">sm</option>
                            <option value="md">md</option>
                            <option value="lg">lg</option>
                            <option value="xl">xl</option>
                          </Select>
                        </Control>
                        <Checkbox
                          checked={buttonDisabled}
                          onChange={setButtonDisabled}
                          label={t('dev.control.disabled')}
                        />
                        <Checkbox
                          checked={buttonLoading}
                          onChange={setButtonLoading}
                          label={t('dev.control.loading')}
                        />
                        <Checkbox
                          checked={buttonPill}
                          onChange={setButtonPill}
                          label={t('dev.control.pill')}
                        />
                      </>
                    }
                  >
                    <Button
                      variant={buttonVariant}
                      size={buttonSize}
                      disabled={buttonDisabled}
                      loading={buttonLoading}
                      pill={buttonPill}
                      icon={<Icon name="plus" size="sm" />}
                    >
                      {t('dev.sample.action')}
                    </Button>
                    <IconButton label={t('dev.sample.more')}>
                      <Icon name="more" />
                    </IconButton>
                    <ButtonGroup>
                      <Button size="sm">{t('dev.sample.board')}</Button>
                      <Button size="sm">{t('dev.sample.list')}</Button>
                    </ButtonGroup>
                    <Tooltip content={t('dev.sample.tooltip')}>
                      <Button variant="ghost">{t('dev.sample.hover')}</Button>
                    </Tooltip>
                  </Playground>
                </section>
              ) : null}

              {section === 'badges' ? (
                <section className={styles.section}>
                  <Playground
                    title="Badge / Chip / Label"
                    controls={
                      <>
                        <Control label={t('dev.control.tone')}>
                          <Select
                            value={badgeTone}
                            onChange={(event) =>
                              setBadgeTone(event.target.value as typeof badgeTone)
                            }
                          >
                            <option value="neutral">neutral</option>
                            <option value="accent">accent</option>
                            <option value="success">success</option>
                            <option value="warning">warning</option>
                            <option value="danger">danger</option>
                          </Select>
                        </Control>
                        <Checkbox
                          checked={chipSelected}
                          onChange={setChipSelected}
                          label={t('dev.control.selected')}
                        />
                      </>
                    }
                  >
                    <Badge tone={badgeTone}>In review</Badge>
                    <Chip
                      selected={chipSelected}
                      onClick={() => setChipSelected((value) => !value)}
                    >
                      Filter
                    </Chip>
                    <Chip onRemove={() => undefined} removeLabel={t('dev.sample.remove')}>
                      backend
                    </Chip>
                    <LabelChip tone={badgeTone}>needs-qa</LabelChip>
                    <StatusDot tone={badgeTone === 'neutral' ? 'neutral' : badgeTone} />
                    <StatusMark state="done" label="Done" />
                    <StatusMark state="active" label="Active" />
                    <StatusMark state="pending" label="Pending" />
                    <StatusMark state="failed" label="Failed" />
                  </Playground>
                </section>
              ) : null}

              {section === 'forms' ? (
                <section className={styles.section}>
                  <Playground
                    title="Input"
                    controls={
                      <>
                        <Checkbox
                          checked={inputInvalid}
                          onChange={setInputInvalid}
                          label={t('dev.control.invalid')}
                        />
                        <Checkbox
                          checked={inputDisabled}
                          onChange={setInputDisabled}
                          label={t('dev.control.disabled')}
                        />
                      </>
                    }
                  >
                    <div className={styles.stackPreview}>
                      <Field
                        label={t('dev.sample.title')}
                        hint={t('dev.sample.hint')}
                        error={inputInvalid ? t('dev.sample.error') : undefined}
                      >
                        <Input
                          value={inputValue}
                          invalid={inputInvalid}
                          disabled={inputDisabled}
                          onChange={(event) => setInputValue(event.target.value)}
                        />
                      </Field>
                      <SearchField placeholder={t('common.search')} />
                      <Textarea placeholder={t('dev.sample.notes')} disabled={inputDisabled} />
                      <NumberInput defaultValue={3} min={0} max={20} />
                      <Slider
                        min={0}
                        max={100}
                        value={slider}
                        onChange={(event) => setSlider(Number(event.target.value))}
                      />
                      <FileField label={t('dev.sample.attach')} hint={t('dev.sample.attachHint')} />
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'choice' ? (
                <section className={styles.section}>
                  <Playground title="Checkbox / Radio / Toggle / Select">
                    <div className={styles.stackPreview}>
                      <Checkbox
                        checked={checked}
                        indeterminate={indeterminate}
                        onChange={setChecked}
                        label={t('dev.sample.checkbox')}
                      />
                      <Checkbox
                        checked={indeterminate}
                        onChange={setIndeterminate}
                        label={t('dev.control.indeterminate')}
                      />
                      <RadioGroup name="view" value={radio} onChange={setRadio} orientation="row">
                        <Radio value="board" label={t('dev.sample.board')} />
                        <Radio value="list" label={t('dev.sample.list')} />
                        <Radio value="timeline" label={t('dev.sample.timeline')} />
                      </RadioGroup>
                      <Toggle
                        checked={toggle}
                        onChange={setToggle}
                        label={t('dev.sample.toggle')}
                      />
                      <Select
                        value={selectValue}
                        onChange={(event) => setSelectValue(event.target.value)}
                      >
                        <option value="todo">To do</option>
                        <option value="review">In review</option>
                        <option value="done">Done</option>
                      </Select>
                      <Combobox
                        options={PEOPLE}
                        value={combo}
                        onChange={setCombo}
                        placeholder={t('dev.sample.assignee')}
                        emptyLabel={t('dev.sample.empty')}
                      />
                      <MultiSelect
                        options={PEOPLE}
                        value={multi}
                        onChange={setMulti}
                        placeholder={t('dev.sample.watchers')}
                        emptyLabel={t('dev.sample.empty')}
                      />
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'dates' ? (
                <section className={styles.section}>
                  <Playground title="Date / Time">
                    <div className={styles.stackPreview}>
                      <DatePicker
                        value={date}
                        onChange={setDate}
                        placeholder={t('dev.sample.pickDate')}
                        clearLabel={t('dev.sample.clear')}
                        todayLabel={t('dev.sample.today')}
                        previousLabel={t('dev.sample.prevMonth')}
                        nextLabel={t('dev.sample.nextMonth')}
                      />
                      <TimePicker value={time} onChange={(event) => setTime(event.target.value)} />
                      <DateTimePicker
                        value={dateTime}
                        onChange={(event) => setDateTime(event.target.value)}
                      />
                      <DueDate value={date} overdue={overdue} emptyLabel={t('dev.sample.noDate')} />
                      <Checkbox
                        checked={overdue}
                        onChange={setOverdue}
                        label={t('dev.control.overdue')}
                      />
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'feedback' ? (
                <section className={styles.section}>
                  <Playground
                    title="Alert / Banner / Progress"
                    controls={
                      <Control label={t('dev.control.tone')}>
                        <Select
                          value={alertTone}
                          onChange={(event) => setAlertTone(event.target.value as typeof alertTone)}
                        >
                          <option value="info">info</option>
                          <option value="success">success</option>
                          <option value="warning">warning</option>
                          <option value="danger">danger</option>
                        </Select>
                      </Control>
                    }
                  >
                    <div className={styles.stackPreview}>
                      <Alert tone={alertTone}>{t('dev.sample.alert')}</Alert>
                      <Banner tone={alertTone} title={t('dev.sample.banner')}>
                        {t('dev.sample.alert')}
                      </Banner>
                      <Progress
                        value={progress}
                        tone={alertTone === 'info' ? 'accent' : alertTone}
                      />
                      <Slider
                        min={0}
                        max={100}
                        value={progress}
                        onChange={(event) => setProgress(Number(event.target.value))}
                      />
                      <Spinner />
                      <Skeleton />
                      <Skeleton
                        circle
                        width="var(--size-avatar-md)"
                        height="var(--size-avatar-md)"
                      />
                      <EmptyState
                        icon="inbox"
                        title={t('dev.sample.emptyTitle')}
                        description={t('dev.sample.empty')}
                      />
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'data' ? (
                <section className={styles.section}>
                  <Playground title="Table / List / Timeline / Stat">
                    <div className={styles.stackPreview}>
                      <Grid columns={3}>
                        <Stat label={t('dev.sample.open')} value="12" />
                        <Stat label={t('dev.sample.blocked')} value="3" tone="danger" />
                        <Stat label={t('dev.sample.done')} value="28" tone="success" />
                      </Grid>
                      <Table>
                        <TableHead>
                          <TableRow>
                            <TableHeader>{t('dev.sample.title')}</TableHeader>
                            <TableHeader>{t('dev.sample.status')}</TableHeader>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          <TableRow>
                            <TableCell>QG-184</TableCell>
                            <TableCell muted>In review</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell>QG-201</TableCell>
                            <TableCell muted>Testing</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                      <List>
                        <ListItem title="QG-184" subtitle="Review merge request" selected />
                        <ListItem title="QG-201" subtitle="Fix flaky test" />
                      </List>
                      <Timeline>
                        <TimelineItem title={t('dev.sample.created')} time="09:12" tone="accent">
                          {t('dev.sample.timelineCreated')}
                        </TimelineItem>
                        <TimelineItem title={t('dev.sample.reviewed')} time="11:40" tone="success">
                          {t('dev.sample.timelineReviewed')}
                        </TimelineItem>
                      </Timeline>
                      <AvatarGroup extraLabel={t('dev.sample.morePeople')}>
                        {[
                          <Avatar key="ada" name="Ada Lovelace" />,
                          <Avatar key="alan" name="Alan Turing" />,
                          <Avatar key="grace" name="Grace Hopper" />,
                          <Avatar key="edsger" name="Edsger Dijkstra" />,
                          <Avatar key="barbara" name="Barbara Liskov" />,
                        ]}
                      </AvatarGroup>
                      <Card compact>
                        <Text>{t('dev.sample.card')}</Text>
                      </Card>
                      <Divider />
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'navigation' ? (
                <section className={styles.section}>
                  <Playground title="Tabs / Breadcrumb / Pagination">
                    <div className={styles.stackPreview}>
                      <Breadcrumb
                        label={t('dev.sample.breadcrumb')}
                        items={[
                          { id: 'flows', label: t('home.section.flows') },
                          { id: 'flow', label: 'QG review' },
                          { id: 'item', label: 'QG-184' },
                        ]}
                      />
                      <Tabs
                        items={[
                          { id: 'all', label: t('dev.sample.all') },
                          { id: 'mine', label: t('dev.sample.mine') },
                        ]}
                        value={tab}
                        onChange={setTab}
                      />
                      <div className={styles.tabStripPreview}>
                        <TabStrip
                          items={[
                            {
                              id: 'all',
                              label: t('dev.sample.all'),
                              icon: <Icon name="chat" size="sm" />,
                            },
                            {
                              id: 'mine',
                              label: t('dev.sample.mine'),
                              icon: <Icon name="chat" size="sm" />,
                            },
                            {
                              id: 'review',
                              label: 'QG review board',
                              icon: <Icon name="chat" size="sm" />,
                            },
                            {
                              id: 'release',
                              label: 'Release notes',
                              icon: <Icon name="chat" size="sm" />,
                            },
                            {
                              id: 'sync',
                              label: 'Sync errors',
                              icon: <Icon name="chat" size="sm" />,
                            },
                          ]}
                          value={tab}
                          onChange={setTab}
                          onClose={() => undefined}
                          closeLabel={t('flow.closeChat')}
                          actions={
                            <IconButton label={t('home.newChat')} size="sm">
                              <Icon name="plus" size="sm" />
                            </IconButton>
                          }
                        />
                      </div>
                      <SegmentedControl
                        items={[
                          { id: 'board', label: t('dev.sample.board') },
                          { id: 'list', label: t('dev.sample.list') },
                        ]}
                        value={segment}
                        onChange={setSegment}
                      />
                      <Stepper
                        current={step}
                        steps={[
                          { id: 'todo', label: 'To do' },
                          { id: 'review', label: 'Review' },
                          { id: 'done', label: 'Done' },
                        ]}
                      />
                      <Button size="sm" variant="ghost" onClick={() => setStep('done')}>
                        {t('dev.sample.nextStep')}
                      </Button>
                      <Pagination
                        page={page}
                        pageCount={5}
                        onChange={setPage}
                        previousLabel={t('dev.sample.prevPage')}
                        nextLabel={t('dev.sample.nextPage')}
                      />
                      <Accordion
                        items={[
                          {
                            id: 'req',
                            title: t('dev.sample.requirements'),
                            content: t('dev.sample.requirementsBody'),
                          },
                          {
                            id: 'src',
                            title: t('dev.sample.sources'),
                            content: t('dev.sample.sourcesBody'),
                          },
                        ]}
                      />
                      <div className={styles.splitPreview}>
                        <SplitPane
                          startMinToken="--size-calendar"
                          endMinToken="--size-panel"
                          defaultEndToken="--size-panel"
                          handleLabel={t('flow.resizeChat')}
                          start={
                            <div className={styles.splitPane}>
                              <Text>{t('flow.layer.visualization')}</Text>
                            </div>
                          }
                          end={
                            <div className={styles.splitPane}>
                              <Text>{t('flow.chatEmptyTitle')}</Text>
                            </div>
                          }
                        />
                      </div>
                      <Toolbar>
                        <ToolbarGroup>
                          <Button size="sm" icon={<Icon name="filter" size="sm" />}>
                            {t('dev.sample.filter')}
                          </Button>
                          <Button size="sm" variant="ghost">
                            {t('dev.sample.sort')}
                          </Button>
                        </ToolbarGroup>
                        <Button size="sm" variant="primary">
                          {t('dev.sample.action')}
                        </Button>
                      </Toolbar>
                      <Menu trigger={<Button size="sm">{t('dev.sample.more')}</Button>}>
                        <MenuLabel>QG-184</MenuLabel>
                        <MenuItem icon={<Icon name="edit" size="sm" />}>
                          {t('dev.sample.edit')}
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem tone="danger" icon={<Icon name="trash" size="sm" />}>
                          {t('dev.sample.remove')}
                        </MenuItem>
                      </Menu>
                      <Menu
                        inline
                        placement="up"
                        trigger={<Button size="sm">{t('home.agentSelect')}</Button>}
                      >
                        <MenuItem icon={<AgentIcon kind="claude" size="sm" />}>
                          {t('agent.claude')}
                        </MenuItem>
                        <MenuItem icon={<AgentIcon kind="cursor" size="sm" />}>
                          {t('agent.cursor')}
                        </MenuItem>
                        <MenuItem icon={<AgentIcon kind="openai" size="sm" />}>
                          {t('agent.openai')}
                        </MenuItem>
                      </Menu>
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'overlays' ? (
                <section className={styles.section}>
                  <Playground title="Modal / Drawer / Toast">
                    <Button onClick={() => setModalOpen(true)}>{t('dev.sample.openModal')}</Button>
                    <Button onClick={() => setDrawerOpen(true)}>
                      {t('dev.sample.openDrawer')}
                    </Button>
                    <Button onClick={() => setToast('success')}>{t('dev.sample.showToast')}</Button>
                    <Modal
                      open={modalOpen}
                      onClose={() => setModalOpen(false)}
                      labelledBy="dev-modal-title"
                      size="compact"
                    >
                      <Stack gap={6} align="start" className={styles.panel}>
                        <Heading as="h2" size="sm" id="dev-modal-title">
                          {t('dev.sample.modalTitle')}
                        </Heading>
                        <Text tone="muted">{t('dev.sample.modalBody')}</Text>
                        <Button onClick={() => setModalOpen(false)}>{t('dev.sample.close')}</Button>
                      </Stack>
                    </Modal>
                    <Drawer
                      open={drawerOpen}
                      onClose={() => setDrawerOpen(false)}
                      labelledBy="dev-drawer-title"
                    >
                      <Stack gap={6} align="start" className={styles.panel}>
                        <Heading as="h2" size="sm" id="dev-drawer-title">
                          {t('dev.sample.drawerTitle')}
                        </Heading>
                        <Text tone="muted">{t('dev.sample.drawerBody')}</Text>
                        <Button onClick={() => setDrawerOpen(false)}>
                          {t('dev.sample.close')}
                        </Button>
                      </Stack>
                    </Drawer>
                    {toast ? (
                      <ToastViewport>
                        <Toast
                          tone={toast}
                          title={t('dev.sample.toastTitle')}
                          dismissLabel={t('dev.sample.close')}
                          onDismiss={() => setToast(null)}
                        >
                          {t('dev.sample.toastBody')}
                        </Toast>
                      </ToastViewport>
                    ) : null}
                  </Playground>
                </section>
              ) : null}

              {section === 'tracker' ? (
                <section className={styles.section}>
                  <Playground
                    title="Priority / Due date"
                    controls={
                      <Control label={t('dev.sample.priority')}>
                        <Select
                          value={priority}
                          onChange={(event) => setPriority(event.target.value as PriorityLevel)}
                        >
                          <option value="highest">highest</option>
                          <option value="high">high</option>
                          <option value="medium">medium</option>
                          <option value="low">low</option>
                          <option value="lowest">lowest</option>
                        </Select>
                      </Control>
                    }
                  >
                    <Priority level={priority} label={priority} />
                    <DueDate value={date} overdue={overdue} emptyLabel={t('dev.sample.noDate')} />
                    <LabelChip tone="accent">review</LabelChip>
                    <LabelChip tone="warning">blocked</LabelChip>
                    <AgentIcon kind="claude" />
                    <AgentIcon kind="cursor" />
                    <AgentIcon kind="openai" />
                  </Playground>
                </section>
              ) : null}

              {section === 'chat' ? (
                <section className={styles.section}>
                  <Playground title="Message / Think / Composer">
                    <div className={styles.stackPreview}>
                      <ChatThink label={t('flow.thinking')} labels={thinkingPhrases(t)} pending />
                      <Message
                        role="assistant"
                        pending
                        thinking="The user wants only their open Jira tasks. I should propose a filter on assignee and status."
                        thinkingLabel={t('flow.thinking')}
                      >
                        {'I am updating the data layer filter now.'}
                      </Message>
                      <MessageThread>
                        <Message role="user">Show my open Jira tasks as a board.</Message>
                        <Message role="user" canceled canceledLabel={t('flow.canceled')}>
                          Stop this answer.
                        </Message>
                        <Message
                          role="assistant"
                          thinking="The user wants a kanban of assigned Jira issues. I should confirm the entity and the status columns."
                          thinkingLabel={t('flow.thoughtFor', { seconds: 4 })}
                        >
                          {
                            'The entity is a **task card**. Next I will set the data filter to issues where you are the assignee.'
                          }
                        </Message>
                      </MessageThread>
                      <ChatDraftCard
                        title={t('flow.draftTitle')}
                        saveLabel={t('flow.draftSave')}
                        discardLabel={t('flow.draftDiscard')}
                        onSave={() => undefined}
                        onDiscard={() => undefined}
                      />
                      <Composer
                        placeholder={t('flow.composerPlaceholder')}
                        usage={t('flow.usageTokens', { count: 1240 })}
                        dictation={dictationTarget(
                          catalog.data?.items ?? [],
                          catalog.data?.items.find((item) => item.connection?.status === 'active')
                            ?.connection?.id ?? null,
                          null,
                        )}
                      />
                    </div>
                  </Playground>
                </section>
              ) : null}

              {section === 'ux' ? (
                <section className={styles.section}>
                  <Playground
                    title="WorkItemCard"
                    controls={
                      <>
                        <Checkbox
                          checked={showPriority}
                          onChange={setShowPriority}
                          label={t('dev.sample.priority')}
                        />
                        <Checkbox
                          checked={showDue}
                          onChange={setShowDue}
                          label={t('dev.sample.due')}
                        />
                        <Checkbox
                          checked={showLabels}
                          onChange={setShowLabels}
                          label={t('dev.sample.labels')}
                        />
                        <Checkbox
                          checked={showProgress}
                          onChange={setShowProgress}
                          label={t('dev.sample.progress')}
                        />
                      </>
                    }
                  >
                    <div className={styles.stackPreview}>
                      <Text tone="muted">{t('dev.uxHint')}</Text>
                      <WorkItemCard
                        config={cardConfig}
                        emptyLabel={t('dev.sample.noDate')}
                        data={{
                          source: 'jira',
                          status: 'risk',
                          title: 'Review merge request for billing sync',
                          key: 'QG-184',
                          priority,
                          dueDate: date,
                          overdue,
                          labels: ['backend', 'review'],
                          assignee: 'Ada Lovelace',
                          progress,
                        }}
                      />
                      <CodeBlock>{JSON.stringify(cardConfig, null, 2)}</CodeBlock>
                    </div>
                  </Playground>
                </section>
              ) : null}
            </div>
          </div>
        </Page>
      </AppContent>
    </>
  );
}

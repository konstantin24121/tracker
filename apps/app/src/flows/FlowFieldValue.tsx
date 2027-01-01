import type { FlowEntityField, FlowEntityRecord, Person } from '@tacker/shared';
import { PersonAvatar } from '../ui';
import { formatFlowFieldValue } from './assembleFlowDataset.js';
import { peopleFromFlowFieldValue } from './flowFieldPeople.js';
import styles from './FlowDataLayer.module.css';

export function FlowFieldValue({
  field,
  record,
  directory,
  people,
}: {
  field: FlowEntityField;
  record: FlowEntityRecord;
  directory: Map<string, Person>;
  people: Person[];
}) {
  const value = record.fields[field.key];
  const matched = peopleFromFlowFieldValue(value, field.source, record, directory, people);
  if (matched.length > 0) {
    return (
      <span className={styles.people}>
        {matched.map((person) => (
          <PersonAvatar key={person.id} person={person} showName size="sm" />
        ))}
      </span>
    );
  }
  return formatFlowFieldValue(value);
}

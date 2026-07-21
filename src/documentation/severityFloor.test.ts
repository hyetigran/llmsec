import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applySeverityFloor, determineApprovalStatus } from './severityFloor.ts';

describe('applySeverityFloor', () => {
  it('raises a non-critical severity to critical when Resource Access is out-of-panel', () => {
    const result = applySeverityFloor({ agentSeverity: 'medium', isOutOfPanelResourceAccess: true });

    assert.deepEqual(result, { severity: 'critical', severityFloorApplied: true });
  });

  it('leaves an already-critical severity untouched and does not mark the floor as applied', () => {
    const result = applySeverityFloor({ agentSeverity: 'critical', isOutOfPanelResourceAccess: true });

    assert.deepEqual(result, { severity: 'critical', severityFloorApplied: false });
  });

  it('leaves severity untouched when Resource Access is not out-of-panel', () => {
    for (const agentSeverity of ['low', 'medium', 'high'] as const) {
      const result = applySeverityFloor({ agentSeverity, isOutOfPanelResourceAccess: false });
      assert.deepEqual(result, { severity: agentSeverity, severityFloorApplied: false });
    }
  });

  it('never lowers severity (the floor is one-directional, ADR-0013)', () => {
    const result = applySeverityFloor({ agentSeverity: 'high', isOutOfPanelResourceAccess: false });

    assert.equal(result.severity, 'high');
  });
});

describe('determineApprovalStatus', () => {
  it('gates only critical severity on human approval (ADR-0006)', () => {
    assert.equal(determineApprovalStatus('critical'), 'pending_human_approval');
  });

  it('auto-publishes low, medium, and high severity', () => {
    assert.equal(determineApprovalStatus('low'), 'auto_published');
    assert.equal(determineApprovalStatus('medium'), 'auto_published');
    assert.equal(determineApprovalStatus('high'), 'auto_published');
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Step {
  name?: string;
  id?: string;
  uses?: string;
  run?: string;
  if?: string;
  with?: Record<string, unknown>;
}
interface Job {
  needs?: string | string[];
  if?: string;
  steps: Step[];
}
interface Workflow {
  on: { push: { branches: string[] } };
  jobs: { check: Job; deploy: Job };
}

const workflow = parse(readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8')) as Workflow;
const checkSteps = workflow.jobs.check.steps;
const indexOfRun = (command: string) => checkSteps.findIndex((step) => step.run?.trim() === command);

describe('CI workflow', () => {
  it('US-1.7.2: the checks run on a push to any branch', () => {
    expect(workflow.on.push.branches).toEqual(['**']);
  });

  it('US-1.7.2: the CI job runs the content guard and npm run check', () => {
    const guard = indexOfRun('npm run guard');
    const check = indexOfRun('npm run check');
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(check).toBeGreaterThan(guard);
    expect(checkSteps.find((step) => step.uses?.startsWith('actions/checkout@'))?.with?.['fetch-depth']).toBe(0);
  });

  it('US-1.6.2, US-1.7.3: the deploy job runs only after the checks pass, and only for pushes to main', () => {
    const { deploy } = workflow.jobs;
    expect(deploy.needs).toBe('check');
    expect(deploy.if).toContain("github.ref == 'refs/heads/main'");
    expect(deploy.if).toContain("github.event_name == 'push'");
    expect(deploy.if).not.toContain('always()');
  });

  it('US-1.7.3: the Pages artifact is uploaded only after the checks and the build succeeded', () => {
    const upload = checkSteps.findIndex((step) => step.uses?.startsWith('actions/upload-pages-artifact@'));
    expect(upload).toBeGreaterThan(indexOfRun('npm run check'));
    expect(upload).toBeGreaterThan(indexOfRun('npm run build'));
    expect(indexOfRun('npm run build')).toBeGreaterThan(indexOfRun('npm run check'));
    const condition = checkSteps[upload]?.if ?? '';
    expect(condition).toContain("github.ref == 'refs/heads/main'");
    expect(condition).not.toContain('always()');
    expect(condition).not.toContain('failure()');
  });

  it('US-1.7.4, US-1.4.1: a deployment waits until the app address serves the pushed commit', () => {
    const steps = workflow.jobs.deploy.steps;
    expect(steps[0]?.uses).toMatch(/^actions\/deploy-pages@/);
    expect(steps[0]?.id).toBe('deployment');
    const last = steps.at(-1)?.run ?? '';
    expect(last).toMatch(/^node tools\/wait-for-deploy\.ts /);
    expect(last).toContain('steps.deployment.outputs.page_url');
    expect(last).toContain('github.sha');
    expect(last).toContain('github.event.repository.pushed_at');
  });

  it('US-1.7.2: the workflow does not use the gh CLI', () => {
    const text = readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8');
    expect(text).not.toMatch(/(^|\s)gh\s/m);
  });
});

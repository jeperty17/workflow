#!/usr/bin/env python3
"""Tests bin/daily.py against throwaway repos: a fake source, a fake GitHub and a fake home."""
import json, os, shutil, subprocess, sys, tempfile, unittest

SCRIPT = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'daily.py')
SKILL = '---\nname: demo\ndescription: A demo skill\n---\n\n# Demo\n\n' + 'Do the demo carefully.\n' * 10


def sh(cwd, *args):
    return subprocess.run(args, cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w').write(text)


class DailyUpdate(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        t = self.tmp
        self.up, self.repo, self.remote = f'{t}/upstream', f'{t}/repo', f'{t}/remote.git'
        os.environ.update(HOME=f'{t}/home', WORKFLOW_NO_NOTIFY='1', GIT_AUTHOR_NAME='t', GIT_COMMITTER_NAME='t',
                          GIT_AUTHOR_EMAIL='t@example.com', GIT_COMMITTER_EMAIL='t@example.com')
        sh(t, 'git', 'init', '-q', '-b', 'main', self.up)
        write(f'{self.up}/skills/demo/SKILL.md', SKILL)
        self.publish('first')
        sh(t, 'git', 'init', '-q', '--bare', '-b', 'main', self.remote)
        sh(t, 'git', 'clone', '-q', self.remote, self.repo)
        write(f'{self.repo}/skills/group/demo/SKILL.md', SKILL)
        write(f'{self.repo}/skills/group/demo/LICENSE', 'MIT\n')
        write(f'{self.repo}/loop/loop.md', 'loop\n')
        write(f'{self.repo}/CLAUDE.global.md', 'rules\n')
        write(f'{self.repo}/bin/skill-sources.json', json.dumps(
            {'demo': {'folder': 'group/demo', 'repo': self.up, 'from': [['skills/demo', '']], 'synced': ''}}))
        shutil.copy(SCRIPT, f'{self.repo}/bin/daily.py')
        sh(self.repo, 'git', 'checkout', '-q', '-B', 'main')
        sh(self.repo, 'git', 'add', '-A')
        sh(self.repo, 'git', 'commit', '-qm', 'start')
        sh(self.repo, 'git', 'push', '-qu', 'origin', 'main')
        self.daily()  # first run records the fingerprint of the untouched copy

    def publish(self, message):
        sh(self.up, 'git', 'add', '-A')
        sh(self.up, 'git', 'commit', '-qm', message)

    def daily(self, *flags):
        return sh(self.repo, sys.executable, 'bin/daily.py', *(flags or ['--force']))

    def local(self, path='skills/group/demo/SKILL.md'):
        return open(f'{self.repo}/{path}').read()

    def pushed(self, path='skills/group/demo/SKILL.md'):
        return sh(self.remote, 'git', 'show', f'main:{path}') + '\n'

    def head(self):
        return sh(self.remote, 'git', 'rev-parse', 'main')

    def assert_held(self, out, reason):
        self.assertIn(reason, out)
        self.assertEqual(self.local(), SKILL)
        self.assertEqual(self.pushed(), SKILL)

    def test_unchanged_source_does_nothing(self):
        before = self.head()
        self.assertIn('updated: nothing; pushed: nothing to push', self.daily())
        self.assertEqual(self.head(), before)

    def test_update_lands_locally_and_on_remote(self):
        write(f'{self.up}/skills/demo/SKILL.md', SKILL + 'A new line.\n')
        write(f'{self.up}/skills/demo/extra.md', 'extra\n')
        self.publish('update')
        self.assertIn('updated: demo; pushed: yes', self.daily())
        self.assertEqual(self.local(), SKILL + 'A new line.\n')
        self.assertEqual(self.pushed(), SKILL + 'A new line.\n')
        self.assertEqual(self.pushed('skills/group/demo/extra.md'), 'extra\n')
        self.assertEqual(self.pushed('skills/group/demo/LICENSE'), 'MIT\n')

    def test_codex_files_are_left_out(self):
        for name in ('openai.yaml', 'helper.toml', 'helper.md'):
            write(f'{self.up}/skills/demo/agents/{name}', 'x\n')
        self.publish('add helpers')
        self.daily()
        self.assertEqual(os.listdir(f'{self.repo}/skills/group/demo/agents'), ['helper.md'])

    def test_renamed_folder_is_held(self):
        sh(self.up, 'git', 'mv', 'skills/demo', 'skills/demo-two')
        self.publish('rename')
        self.assert_held(self.daily(), 'removed or renamed upstream')

    def test_pointer_is_held(self):
        write(f'{self.up}/skills/demo/SKILL.md', '---\nname: demo\ndescription: Alias for /other\n---\nUse /other.\n')
        self.publish('pointer')
        self.assert_held(self.daily(), 'pointer')

    def test_manual_only_flag_is_held(self):
        write(f'{self.up}/skills/demo/SKILL.md', SKILL.replace('name: demo', 'name: demo\ndisable-model-invocation: true'))
        self.publish('manual only')
        self.assert_held(self.daily(), 'stopped the agent')

    def test_symlink_is_held(self):
        os.symlink('/etc/hosts', f'{self.up}/skills/demo/hosts')
        self.publish('symlink')
        self.assert_held(self.daily(), 'symlink')

    def test_your_edit_is_never_overwritten_but_is_pushed(self):
        write(f'{self.repo}/skills/group/demo/SKILL.md', SKILL + 'My edit.\n')
        write(f'{self.up}/skills/demo/SKILL.md', SKILL + 'Their edit.\n')
        self.publish('update')
        self.assertIn('you edited your copy', self.daily())
        self.assertEqual(self.local(), SKILL + 'My edit.\n')
        self.assertEqual(self.pushed(), SKILL + 'My edit.\n')

    def test_real_key_is_not_committed(self):
        before = self.head()
        write(f'{self.repo}/CLAUDE.global.md', 'key sk-ant-' + 'a1' * 30 + '\n')
        self.assertIn('looks like a real key', self.daily())
        self.assertEqual(self.head(), before)

    def test_new_unfiled_skill_and_own_code_stay_local(self):
        before = self.head()
        write(f'{self.repo}/skills/_new/private/SKILL.md', SKILL)
        write(f'{self.repo}/bin/half-done.py', 'x = 1\n')
        self.assertIn('skills/_new', self.daily())
        self.assertEqual(self.head(), before)

    def test_runs_once_a_day(self):
        self.assertIn('Already ran today', self.daily('--scheduled'))


if __name__ == '__main__':
    unittest.main()

#!/bin/zsh
# How many agents of every running workflow have started and delivered.
cd ~/.claude/projects/project/9e2485ef-61b9-4092-9957-b99686a600dd/subagents/workflows
for r in wf_0d5e4b34-a33:complete wf_693dd038-4e4:nuclear wf_ae32d964-cb6:weapons wf_3ccc46fc-819:banks wf_5477dcdc-dc4:people-hit wf_d44a9cd2-aca:menu-design wf_cc2bc42c-03b:wind wf_e5e3b03a-0e3:perf wf_7aed08b7-9a4:inside wf_f1600bb7-a09:rock-look wf_aaa008dd-75f:electric wf_69bc9f9c-f0d:ore wf_9d6347a1-788:breakable wf_c77b1abf-4f6:menu-build wf_77fd93c9-bec:languages; do
  f=${r%%:*}/journal.jsonl; printf "%s %s/%s  " ${r#*:} $(grep -c '"type":"result"' $f 2>/dev/null) $(grep -c '"type":"started"' $f 2>/dev/null)
done; echo

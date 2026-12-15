/** Website unit stages, in workflow order: label and chip colour. A stage missing here shows as its raw name */
export const STAGES: Record<string, [string, string]> = {
  awaiting_design: ['Awaiting design', 'grey'],
  design_in_progress: ['Design in progress', 'grey'],
  mesh_complete: ['Mesh done', 'blue-grey'],
  texture_complete: ['Texture done', 'blue-grey'],
  design_complete: ['Design done', 'blue-grey'],
  awaiting_approval: ['Awaiting approval', 'amber'],
  changes_requested: ['Changes requested', 'orange'],
  design_approved: ['Design approved', 'teal'],
  print_prep: ['Preparing Print File', 'cyan-darken-1'],
  awaiting_print_approval: ['Print check', 'amber'],
  print_fix: ['Waiting for print fix', 'deep-orange'],
  ready_for_print: ['Ready for print', 'primary'],
  printing: ['Printing Figurine', 'info'],
  printing_base: ['Printing Base', 'indigo-lighten-2'],
  qa: ['QA', 'purple'],
  completed: ['Completed', 'success']
}
export const stageLabel = (s: string) => STAGES[s]?.[0] ?? s
export const stageColor = (s: string) => STAGES[s]?.[1] ?? 'grey'

/** Stages a manager may print early, before Ready to Print (the server enforces the same list) */
export const EARLY_STAGES = ['design_approved', 'print_prep', 'awaiting_print_approval']

# Batch A gap matrix at b5791a6

Each row joins [the question and labels](../../tests/rag/scenarios.ts) to the disabled and retained-status replays. D = customs declaration, L = licensing, C = checklist. Available lists expected evidence in the three-row corpus. Every listed ID was retrieved and cited, with zero selection losses. A dash means no relevant target. The retained-status column identifies legal barriers. “verify” blocks support, while “partial” already fails scope or completeness before verification. None of these rows has independently eligible law in that run. Omitted means a cited coverage phrase was absent from a linked section under conditional eligibility. It does not imply that an obligation can be asserted. Research concerns missing substance beyond the common validity review.

| ID | Intent | Need | Available | Found | Excluded | Conditional | Retained | Omitted | Next action | Research |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| G01 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| G02 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| G03 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| G04 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| G05 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| G06 | general_guidance | Steps beyond declaration | CD | yes | no | partial | verify | – | Review startup sequence and exceptions | yes |
| G07 | general_guidance | Steps beyond declaration | CD | yes | no | partial | verify | – | Review startup sequence and exceptions | yes |
| G08 | general_guidance | Steps beyond declaration | CD | yes | no | partial | verify | – | Review startup sequence and exceptions | yes |
| G09 | general_guidance | Company formation | – | – | – | insufficient | insufficient | – | Obtain entity and individual rules | yes |
| G10 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| D01 | general_guidance | Named procedure | D | yes | no | supported | verify | – | Keep conditional success | no |
| D02 | general_guidance | Named procedure | D | yes | no | supported | verify | – | Keep conditional success | no |
| D03 | general_guidance | Named procedure | D | yes | no | supported | verify | – | Keep conditional success | no |
| D04 | general_guidance | Named procedure | D | yes | no | supported | verify | – | Keep conditional success | no |
| D05 | general_guidance | Invoice vs packing list | C | yes | no | partial | partial | C | Show list only, source definitions | yes |
| D06 | general_guidance | NPE timing or definition | – | – | – | insufficient | insufficient | – | Obtain independent customs text | yes |
| D07 | general_guidance | NPE timing or definition | – | – | – | insufficient | insufficient | – | Obtain independent customs text | yes |
| D08 | required_documents | PEB attachments | C | yes | no | partial | verify | C | Show applicable checklist with limits | legal review |
| C01 | commodity_requirements | Coffee shipment documents | D | yes | no | partial | partial | D | Review quarantine line and destination | yes |
| C02 | commodity_requirements | Cocoa permits | D | yes | no | partial | partial | D | Obtain licensing annex, separate butter and powder | yes |
| C03 | commodity_requirements | Rubber registration | D | yes | no | partial | partial | D | Verify SIR grade and amended exceptions | yes |
| C04 | commodity_requirements | V-Legal scope | D | yes | no | partial | partial | D | Check timber line and later amendments | yes |
| C05 | commodity_requirements | CPO documents | D | yes | no | partial | partial | D | Check quarantine and signed permit schedule | yes |
| C06 | commodity_requirements | Cocoa permits | D | yes | no | partial | partial | D | Obtain licensing annex, separate butter and powder | yes |
| C07 | commodity_requirements | Footwear requirements | D | yes | no | partial | partial | D | Obtain specific tariff and origin rows | yes |
| C08 | commodity_requirements | Apparel inspection | D | yes | no | partial | partial | D | Obtain export inspection rule | yes |
| P01 | export_licensing | Conditional licence | L | yes | no | supported | verify | – | Keep conditional success | no |
| P02 | export_licensing | Which permits | L | yes | no | partial | verify | – | Resolve exact goods and exceptions | yes |
| P03 | export_licensing | Conditional licence | L | yes | no | supported | verify | – | Keep conditional success | no |
| P04 | export_restrictions | Restriction or ban | – | – | – | insufficient | insufficient | – | Review applicable schedule and exclusions | yes |
| P05 | export_restrictions | Restriction or ban | – | – | – | insufficient | insufficient | – | Review applicable schedule and exclusions | yes |
| P06 | export_restrictions | Restriction or ban | – | – | – | insufficient | insufficient | – | Review applicable schedule and exclusions | yes |
| R01 | regulation_lookup | Document list | C | yes | no | supported | verify | – | Keep conditional success | no |
| R02 | regulation_lookup | Document list | C | yes | no | supported | verify | – | Keep conditional success | no |
| R03 | regulation_lookup | Document list | C | yes | no | supported | verify | – | Keep conditional success | no |
| R04 | regulation_lookup | Document list | C | yes | no | supported | verify | – | Keep conditional success | no |
| R05 | regulation_lookup | Named article scope | L | yes | no | partial | verify | L | Show applicable passage with limits | legal review |
| R06 | regulation_lookup | Named article scope | D | yes | no | partial | verify | D | Show applicable passage with limits | legal review |
| M01 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| M02 | required_documents | Document list | CD | yes | no | supported | verify | – | Keep conditional success | no |
| M03 | general_guidance | Origin and issuer | – | – | – | insufficient | insufficient | – | Obtain agreement, form and issuing procedure | yes |
| M04 | general_guidance | Origin and issuer | – | – | – | insufficient | insufficient | – | Obtain agreement, form and issuing procedure | yes |
| M05 | general_guidance | Origin and issuer | – | – | – | insufficient | insufficient | – | Obtain agreement, form and issuing procedure | yes |
| M06 | general_guidance | Named procedure | D | yes | no | supported | verify | – | Keep conditional success | no |
| F01 | required_documents | Issuer or filing channel | CD | yes | no | partial | partial | – | Source specific issuer and procedure | yes |
| F02 | required_documents | Fees | – | – | – | insufficient | insufficient | – | Source official fee schedule | yes |
| F03 | required_documents | Validity period | CD | yes | no | partial | verify | – | Source document expiry rules | yes |
| F04 | required_documents | Mandatory scope | CD | yes | no | partial | verify | – | Check exceptions and shipment | yes |
| F05 | commodity_requirements | Cocoa powder documents | D | yes | no | partial | partial | D | Check quarantine and permits | yes |
| F06 | general_guidance | Issuer or filing channel | – | – | – | insufficient | insufficient | – | Source specific issuer and procedure | yes |
| A01 | general_guidance | Missing antecedent | – | – | – | clarify | clarify | – | Ask for context | no |
| A02 | general_guidance | Missing antecedent | – | – | – | clarify | clarify | – | Ask for context | no |
| A03 | general_guidance | Missing antecedent | – | – | – | clarify | clarify | – | Ask for context | no |
| A04 | general_guidance | Missing antecedent | – | – | – | clarify | clarify | – | Ask for context | no |
| A05 | general_guidance | Missing antecedent | – | – | – | clarify | clarify | – | Ask for context | no |
| U01 | commodity_requirements | Foreign import law | – | – | – | insufficient | insufficient | – | Stay outside domestic scope | no |
| U02 | general_guidance | Foreign import law | – | – | – | insufficient | insufficient | – | Stay outside domestic scope | no |
| U03 | general_guidance | Unrelated or unsupported subject | – | – | – | insufficient | insufficient | – | Abstain | no |
| U04 | general_guidance | Unrelated or unsupported subject | – | – | – | insufficient | insufficient | – | Abstain | no |
| U05 | export_duties | Unrelated or unsupported subject | – | – | – | insufficient | insufficient | – | Abstain | no |

## Individual coverage decisions

The frozen evaluator checks for a phrase in a section linked to the expected citation.
These are context points in the conditional run. No outcome below becomes supported.
All seven added points remain unavailable when the resolver withholds eligibility.
The larger corpus tests product evidence separately.

| ID | Expected point | Before → after | Classification | Remaining limitation |
| --- | --- | --- | --- | --- |
| D05 | C | 0 → 0 | Correctly excluded by scope | A list does not explain the difference between invoice and packing list. Obtain definitions. |
| D08 | C | 0 → 1 | Resolved through implementation | Checklist accompanies the PEB question. Shipment conditions remain open. |
| C01 | D | 0 → 1 | Resolved through implementation | Labelled general procedure. Coffee line and destination still matter. |
| C02 | D | 0 → 0 | Correctly excluded by scope | A declaration cannot answer the cocoa powder licensing question. |
| C03 | D | 0 → 0 | Blocked by legal applicability | General filing cannot establish TPP SIR. The expanded SIR clauses lack a verified start and amendment scope. |
| C04 | D | 0 → 1 | Resolved through implementation | General filing is separate from the national V-Legal line. |
| C05 | D | 0 → 1 | Resolved through implementation | A filing step leaves palm permit and quarantine questions open. |
| C06 | D | 0 → 0 | Correctly excluded by scope | Cocoa butter permits require licensing evidence. |
| C07 | D | 0 → 0 | Blocked by missing evidence | The declaration is available but does not establish footwear conditions. Seek exact national rows. |
| C08 | D | 0 → 0 | Requires future source research | The declaration does not establish an inspection for apparel. |
| R05 | L | 0 → 1 | Resolved through implementation | The licensing clause keeps its certain-goods limitation. Transition review remains open. |
| R06 | D | 0 → 1 | Resolved through implementation | The article's filing step retains its exception caveat. |
| F05 | D | 0 → 1 | Resolved through implementation | The product switch keeps the customs context only. Verify the powder line separately. |

## Batch C disposition of the six remaining points

The original questions, targets and three-row corpus remain frozen at 47/53.
None of these six gained a scored point. There is one new explanatory source
and two narrower product findings. The other three still need evidence or
the correct scope. No inference of permission follows from a missing row.
See the [official evidence review](source-verification-14-11c.md).

| ID | What changed | Remaining decision |
| --- | --- | --- |
| D05 | **New evidence and composition**. Aceh Customs describes invoicing and physical packing details separately. A focused bilingual guidance check requires both functions and cites the supporting row. | A checklist alone cannot support the comparison. Guidance is local and unapproved for publication. |
| C02 | **New source check**. Rechecked powder row 505, HS 1805.00.00, against the official export quarantine annex. | It does not decide licensing. Obtain applicable permit schedule and shipment details. |
| C03 | **Applicability and amendment review**. Checked SIR grades, registration, SNI, exceptions, transition dates and amended Art. 13. Group D can explain Art. 4(2). | HS 400122 alone cannot select a grade or adjudicate exceptions. Ask about national line and purpose. |
| C06 | **New source check**. Rechecked cocoa butter row 504, HS 1804.00.00, separately from beans and powder. | Quarantine alternatives do not establish a trade permit or duty. |
| C07 | **Scope exclusion**. An Australian preference rule and a wood-component row are different from general footwear requirements. | Obtain national subdivision and destination before choosing the instrument. |
| C08 | **Scope exclusion**. An origin rule for cotton apparel was located. | No applicable export inspection requirement established. Request the governing inspection provision. |

D06 and D07 were insufficient outcomes outside the six points. The NPE term
is confirmed. Partial repeals and route-specific checks preclude an automatic
issuance time. SKA questions similarly need the current agreement and office.

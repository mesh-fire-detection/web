import { Page } from '@components/layout/Page'
import { DataTable, type Column } from '@components/shared/page/DataTable'
import { Container, Section } from '@components/shared/primitives/Layout'
import { Badge } from '@components/shared/widgets/Badge'
import { enclosureContent } from '@core/content/build/enclosure'

type PartRow = (typeof enclosureContent.catalog.rows)[number]

const { catalog } = enclosureContent

const text = (key: Exclude<keyof PartRow, 'model'>): Column<PartRow> => ({
    key,
    header: catalog.columns[key],
    sortValue: (row) => row[key],
    render: (row) => row[key],
})

const COLUMNS: readonly Column<PartRow>[] = [
    text('group'),
    text('part'),
    text('code'),
    text('file'),
    {
        key: 'model',
        header: catalog.columns.model,
        render: (row) => <Badge kind={row.model === 'YES' ? 'live' : 'warn'}>{row.model}</Badge>,
    },
]

/** Every part of the node by its code, as in the hardware repository's PARTS.md. */
export function PartsPage() {
    return (
        <Page title={catalog.title} eyebrow={catalog.eyebrow} lede={catalog.lede}>
            <Section space='md'>
                <Container>
                    <DataTable
                        label={catalog.title}
                        columns={COLUMNS}
                        rows={catalog.rows}
                        getRowKey={(row) => row.code}
                        dense
                    />
                </Container>
            </Section>
        </Page>
    )
}

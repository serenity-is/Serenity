import { getSampleTabs } from "@serenity-is/demo.northwind";

export function SampleInfo(props: {
    children?: any;
    contentTitle?: string;
    sources?: string[];
}): any {
    const samplePagePath = getSamplePagePath();
    const samplePageFile = (samplePagePath?.split('/').pop() ?? "UnknownPage");
    // a grid that gridPageInit created may have put its title, e.g. Orders, in the header of the page, where the name of the
    // sample takes its place
    const pageHeader = document.querySelector("section.content > .s-page-header");
    // the samples in the tabs of a page have its title as their heading
    const page = getSampleTabs();
    const title = props.contentTitle ?? page?.title ?? document.title?.split(' - ').slice(0, -1).join(' - ');
    const markup = (<>
        {title && !pageHeader && <section class="content-header">
            <h1>{title}</h1>
        </section>}
        {page?.tabs}
        <div class="alert alert-info alert-dismissible s-sample-info">
            <button type="button" class=" btn-close" data-dismiss="alert" data-bs-dismiss="alert" aria-hidden="true"></button>
            {props.children}

            <p class="s-sample-sources">
                <b>Source Files: </b>
                <SampleSourceLink path={samplePageFile + ".tsx"} />
                {props.sources?.map(s => {
                    return <>, <SampleSourceLink path={s.match(/^.[a-z]+$/) ? (samplePageFile + s) : s} /></>
                })}
            </p>
        </div>
    </>);

    if (pageHeader) {
        const heading = pageHeader.querySelector("[role=heading], h1");
        if (title && heading)
            heading.textContent = title;
        pageHeader.after(markup);
    }
    else
        document.querySelector("section.content")?.prepend(markup);
    return markup;
}

export function SampleSourceLink(props: { path: string }) {
    let filename = props.path.split('/').pop();
    let href = (document.querySelector('meta[name="repository-blob-url"]')?.getAttribute('content') ?? '#/');;
    if (props.path?.startsWith("/")) {
        href += props.path.substring(1);
    }
    else { 
        const sampleFolder = getSamplePagePath()?.split('/').slice(0, -1).join('/');
        href += "common-features/src/demo.basicsamples/" + sampleFolder + "/" + props.path;
    };
    return <a class="s-sample-source-link" target="_blank" href={href}>{filename}</a>
}

let samplePagePath: string;

export function getSamplePagePath() {

    if (samplePagePath !== void 0)
        return samplePagePath;

    samplePagePath = document.querySelector("meta[name='sample-page-path']")?.getAttribute("content") ?? "";
    samplePagePath = samplePagePath.replace(/^~/, "")
    samplePagePath = samplePagePath.replace(/^\/Serenity.Demo.BasicSamples\/esm\//, '');
    samplePagePath = samplePagePath.replace(/\.js$/, '');
    return samplePagePath;
}
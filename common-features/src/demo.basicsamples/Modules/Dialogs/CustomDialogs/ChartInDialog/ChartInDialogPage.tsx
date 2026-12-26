import { Attributes, BaseDialog } from "@serenity-is/corelib";
import { nonModalDialog } from "@serenity-is/demo.northwind";
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale } from "chart.js";
import { SampleInfo } from "../../../sample-info";
import { BasicSamplesService } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import "./ChartInDialogPage.css";
import { makeModalDraggable, makeModalMaximizable } from "./modal-utils";

Chart.register(BarController, BarElement, CategoryScale, Legend, LinearScale);

const chartColors = ['#4E79A7', '#A0CBE8', '#F28E2B', '#FFBE7D', '#59A14F', '#8CD17D', '#B6992D', '#F1CE63', '#499894', '#86BCB6',
    '#E15759', '#FF9D9A', '#79706E', '#BAB0AC', '#D37295', '#FABFD2', '#B07AA1', '#D4A6C8', '#9D7660', '#D7B5A6'];

export default () => {
    const buttonClick = () => new ChartInDialog().dialogOpen();

    document.getElementById("PanelDiv").append(
        <button class="btn btn-block btn-primary" onClick={buttonClick}>Launch Dialog</button>);

    buttonClick();

    return <SampleInfo sources={[".css"]}>
        <p>This sample demonstrates showing a resizable chart in a dialog. A service counts the Northwind orders of all years by their month and shipper.</p>
        <p>You can drag, resize and maximize it, and go on using the page under it. Click the button below to open more of them.</p>
    </SampleInfo>
}

export class ChartInDialog<P = {}> extends BaseDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples, [Attributes.maximizable]);

    declare private canvas: HTMLCanvasElement;

    protected override onDialogOpen() {
        super.onDialogOpen();

        BasicSamplesService.OrdersByShipper({}, response => {
            new Chart(this.canvas, {
                type: "bar",
                data: {
                    labels: response.Values.map(x => x.Month),
                    datasets: response.ShipperKeys.map((shipperKey, shipperIdx) => ({
                        label: response.ShipperLabels[shipperIdx],
                        backgroundColor: chartColors[shipperIdx % chartColors.length],
                        data: response.Values.map((x, ix) => response.Values[ix][shipperKey])
                    }))
                }
            });
        });
    }

    protected override renderContents(): any {
        return (<canvas id={`${this.idPrefix}Chart`} ref={el => this.canvas = el}></canvas>);
    }

    protected override getDialogOptions() {
        const opt = super.getDialogOptions();
        opt.title = 'Orders by Shipper';
        return nonModalDialog(opt);
    }

    protected override initDialog() {
        super.initDialog();

        makeModalMaximizable(this.dialog);
        makeModalDraggable(this.dialog);
    }
}

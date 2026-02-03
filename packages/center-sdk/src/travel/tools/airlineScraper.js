/**
 * This can be toolified by using it in a headless browser or the like
 * for now I just want to store code I gave PO somewhere
 */
// a global variable to store our data as we traverse data
let csv = [];
const getRows = async (maxPages = 300) => {
	let allRows = $('.airlinecodessearchblock .datatable tbody tr');
	let cells = [...allRows].map((row) => $(row).find('td'));
	// I'm just creating CSV lines, but could just as easily create objects
	let lines = cells.map((tds) =>
		[...tds]
			.map((td) => `"${$(td).text()}"`)
			.join(','),
	);
	csv = csv.concat(lines);
	const isMore = await next();
	if (isMore && maxPages > 1) {
		getRows(--maxPages);
	} else {
		console.log(csv.join('\n'));
	}
};

// click next button, and wait awhile
const next = async () => {
	const nextButton = $('.airlinecodessearchblock .pagination-link').last();
	if (nextButton.hasClass('is-disabled')) {
		return false;
	}
	return new Promise((resolve) => {
		const offset = Math.random() * 2000;
		nextButton.click();
		// wait between 5 and 7 seconds (just picked random time frame)
		setTimeout(() => {
			resolve(true);
		}, 5000 + offset);
	});
};

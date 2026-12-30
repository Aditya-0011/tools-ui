#include "xdiff.h"

void heap_reset(void);

typedef struct {
	int *values;
	long count;
	long room;
} hunks_t;

static hunks_t hunks;

static int add_hunk(long old_start, long old_count, long new_start,
		    long new_count, void *priv)
{
	hunks_t *out = priv;

	if (out->count + 4 > out->room) {
		long room = out->room ? out->room * 2 : 256;
		int *values = realloc(out->values, room * sizeof(int));
		if (!values)
			return -1;
		out->values = values;
		out->room = room;
	}
	out->values[out->count++] = old_start;
	out->values[out->count++] = old_count;
	out->values[out->count++] = new_start;
	out->values[out->count++] = new_count;
	return 0;
}

__attribute__((export_name("reserve"))) char *reserve(size_t size)
{
	heap_reset();
	hunks = (hunks_t){ 0 };
	return malloc(size);
}

__attribute__((export_name("compare"))) long compare(char *text, long old_size,
						     long new_size)
{
	mmfile_t before = { text, old_size };
	mmfile_t after = { text + old_size, new_size };
	xpparam_t params = { .flags = XDF_INDENT_HEURISTIC };
	xdemitconf_t config = { .hunk_func = add_hunk };
	xdemitcb_t callback = { .priv = &hunks };

	if (xdl_diff(&before, &after, &params, &config, &callback) < 0)
		return -1;
	return hunks.count / 4;
}

__attribute__((export_name("hunks"))) int *hunk_values(void)
{
	return hunks.values;
}

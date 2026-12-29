using System.Collections.Generic;

namespace RightOfWay.Sim
{
    public sealed partial class LineStats
    {
        /// <summary>Freight km by owned corridor id, in the order quote() adds them (corridors.mjs freightFee).</summary>
        public List<KeyValuePair<string, double>> Carried;
    }
}
